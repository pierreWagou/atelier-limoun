import { expect, test } from '@playwright/test';

// JS fallback (src/components/details-accordion.ts) for browsers without
// interpolate-size (Safari/Firefox), where the stylesheet cannot animate
// ::details-content height between 0 and auto. Chromium is patched to
// report the feature as unsupported so the fallback path runs here too;
// heights are sampled on the animated wrapper, which the fallback alone
// drives (the CSS ::details-content transition also runs in Chromium and
// would double-animate the close — wrapper heights stay single-phase).
// Rows are pinned by id: the fallback temporarily strips the group
// `name` while animating, so name-based locators would re-resolve.
test('details accordion animates heights without interpolate-size', async ({ page }) => {
  await page.addInitScript(() => {
    const original = CSS.supports.bind(CSS);
    CSS.supports = ((condition: string, value?: string) => {
      const text = value ? `${condition}: ${value}` : condition;
      if (text.includes('interpolate-size')) return false;
      return value ? original(condition, value) : original(condition);
    }) as typeof CSS.supports;
  });
  await page.goto('/toiles');
  const rows = page.locator('details[name="details"]');
  // A seeded CI database may carry no practical-details rows.
  test.skip((await rows.count()) < 2, 'no details accordion rendered');
  await rows.nth(0).evaluate((el) => {
    el.id = 'acc-0';
  });
  await rows.nth(1).evaluate((el) => {
    el.id = 'acc-1';
  });
  const row = (index: number) => page.locator(`#acc-${index}`);
  await expect(row(0)).toHaveAttribute('data-details-accordion-bound', '1');
  const closedDetailsHeight = await row(1).evaluate((el) =>
    Math.round(el.getBoundingClientRect().height),
  );

  const wrapperHeight = (index: number) =>
    row(index).evaluate((el) =>
      Math.round(el.querySelector(':scope > div')?.getBoundingClientRect().height ?? 0),
    );
  const isOpen = (index: number) =>
    row(index).evaluate((el) => (el instanceof HTMLDetailsElement ? el.open : false));
  const sampleDuring = async (index: number) => {
    const samples: number[] = [];
    for (let i = 0; i < 10; i++) {
      samples.push(await wrapperHeight(index));
      await page.waitForTimeout(30);
    }
    return samples;
  };

  // Open animates the wrapper height up to its natural height.
  await row(0).scrollIntoViewIfNeeded();
  await row(0).locator('summary').click();
  const openSamples = await sampleDuring(0);
  await expect.poll(() => isOpen(0)).toBe(true);
  const openHeight = await wrapperHeight(0);
  expect(openHeight).toBeGreaterThan(20);
  expect(openSamples.some((h) => h > 4 && h < openHeight - 4)).toBe(true);

  // Opening a sibling animates it open and the previous row closed,
  // then restores the exclusive-group names.
  await row(1).locator('summary').click();
  const siblingSamples = await sampleDuring(0);
  await expect.poll(() => isOpen(0)).toBe(false);
  await expect.poll(() => isOpen(1)).toBe(true);
  expect(siblingSamples.some((h) => h > 4 && h < openHeight - 4)).toBe(true);
  await expect(row(0)).toHaveAttribute('name', 'details');
  await expect(row(1)).toHaveAttribute('name', 'details');

  // Close animates back down to a fully collapsed wrapper.
  const secondHeight = await wrapperHeight(1);
  await row(1).locator('summary').click();
  const closeSamples = await sampleDuring(1);
  await expect.poll(() => isOpen(1)).toBe(false);
  expect(closeSamples.some((h) => h > 4 && h < secondHeight - 4)).toBe(true);
  // The closed wrapper's own rect still reports its natural height in
  // Chromium (hidden content keeps layout size); the row itself must
  // settle back to its closed height. Poll: in Chromium the stylesheet
  // transition tails the JS close, so settling takes a few hundred ms.
  await expect
    .poll(() => row(1).evaluate((el) => Math.round(el.getBoundingClientRect().height)))
    .toBe(closedDetailsHeight);
});
