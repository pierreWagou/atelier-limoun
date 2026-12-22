import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const routes = [
  '/',
  '/toiles',
  '/papeterie',
  '/contact',
  '/a-propos',
  '/galerie',
  // Unknown URLs 404 (legacy /galerie/<slug> now redirects to the mosaic):
  // the branded 404 must still lay out cleanly.
  '/page-inexistante',
];

const keyTargets = [
  'header nav a',
  // Home h1 lives in the fullscreen wall slot (outside main) by design.
  'h1',
  'main a:not([tabindex="-1"])',
  'main form button[type="submit"]',
];

async function layoutSnapshot(page: Page) {
  const errors: Error[] = [];
  page.on('pageerror', (err: Error) => errors.push(err));
  return errors;
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `horizontal overflow: scrollWidth ${overflow.scrollWidth} > innerWidth ${overflow.innerWidth}`,
  ).toBeLessThanOrEqual(overflow.innerWidth + 1);
}

async function expectKeyElementsLaidOut(page: Page) {
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  const h1 = page.locator('h1').first();
  await expect(h1).toBeVisible();
  const box = await h1.boundingBox();
  expect(box, 'h1 has a bounding box').not.toBeNull();
  if (!box) throw new Error('h1 has no bounding box');
  const viewport = page.viewportSize();
  expect(box.x, 'h1 starts inside the viewport').toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width, 'h1 ends inside the viewport').toBeLessThanOrEqual(
    (viewport?.width ?? 1440) + 1,
  );
}

async function expectNoKeyOverlaps(page: Page) {
  const collected = await page.evaluate((selectors: string[]) => {
    const rects: { x: number; y: number; width: number; height: number }[] = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.offsetParent === null && el.tagName !== 'BODY') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        rects.push({ x: r.x, y: r.y, width: r.width, height: r.height });
      }
    }
    return rects;
  }, keyTargets);

  // One element can match several selectors (e.g. the contact submit is
  // both `.cta-button` and `button[type="submit"]`) — compare each box once.
  const boxes = collected.filter(
    (box, index) =>
      collected.findIndex(
        (other) =>
          Math.abs(other.x - box.x) < 1 &&
          Math.abs(other.y - box.y) < 1 &&
          Math.abs(other.width - box.width) < 1 &&
          Math.abs(other.height - box.height) < 1,
      ) === index,
  );

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(
        overlapX > 4 && overlapY > 4,
        `key elements overlap: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
      ).toBe(false);
    }
  }
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 375, height: 667 },
]) {
  test.describe(`design layout ${viewport.width}px`, () => {
    test.use({ viewport });

    for (const route of routes) {
      test(`${route} has no overflow, overlap, or clipped h1`, async ({ page }) => {
        const pageErrors = await layoutSnapshot(page);
        await page.goto(route);
        await expectNoHorizontalOverflow(page);
        await expectKeyElementsLaidOut(page);
        await expectNoKeyOverlaps(page);
        expect(pageErrors).toEqual([]);
      });
    }
  });
}
