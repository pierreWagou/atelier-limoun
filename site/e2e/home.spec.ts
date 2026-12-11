import { expect, test } from '@playwright/test';

test('home renders hero and livre d’or', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // The livre d'or renders its title on the book cover, not as a section
  // heading — the region itself (with its accessible name) is the contract.
  const book = page.getByRole('region', { name: /Les mots.*mariés/ });
  await expect(book).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test('home shows prestation cards and contact CTA', async ({ page }) => {
  await page.goto('/');

  const prestations = page.getByRole('region', { name: 'Prestations' });
  await expect(page.getByRole('heading', { name: 'Prestations' })).toBeVisible();
  // Slugs are structural (routes); titles are owner-edited weekly and must
  // never gate the test.
  await expect(prestations.locator('a[href="/toiles"]').first()).toBeVisible();
  await expect(prestations.locator('a[href="/papeterie"]').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Une question ?' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Contact' })
      .getByRole('link', { name: 'Parlons de votre projet' }),
  ).toHaveAttribute('href', '/contact');
});

test('wall hero is exactly one viewport with a single arrow exit', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('[data-artwall]');
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  expect(box, 'wall has a bounding box').not.toBeNull();
  if (!box) throw new Error('wall has no bounding box');
  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  expect(box.height).toBeGreaterThan(viewport.height - 2);
  expect(box.height).toBeLessThan(viewport.height + 2);
  const arrow = stage.locator('[data-artwall-arrow]');
  await expect(arrow).toBeVisible();
  await expect(arrow).toHaveAttribute('href', '#contenu');
  // Synthetic click: the arrow's idle nudge animation never settles, so a
  // real Playwright click would wait for stability forever. The one-second
  // flight then lands the content header at the top of the viewport.
  const endY = await page.evaluate(() => document.querySelector('header')?.offsetTop ?? 0);
  const titleX0 = await page.evaluate(
    () => document.querySelector('.artwall-copy h1')?.getBoundingClientRect().x ?? 0,
  );
  const arrowX0 = await page.evaluate(
    () => document.querySelector('[data-artwall-arrow]')?.getBoundingClientRect().x ?? 0,
  );
  await arrow.dispatchEvent('click');
  // No horizontal shift mid-flight: the reserved scrollbar gutter must
  // keep the viewport width (and centered content) exactly still. The
  // gutter rule itself is asserted because headless Chromium uses overlay
  // scrollbars (no layout shift to catch); the sampling guards real
  // browsers where scrollbars take space.
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter),
  ).toBe('stable');
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(120);
    const x = await page.evaluate(
      () => document.querySelector('.artwall-copy h1')?.getBoundingClientRect().x ?? 0,
    );
    expect(Math.abs(x - titleX0)).toBeLessThanOrEqual(1);
    // The arrow centers itself with translateX(-50%): an inline transform
    // (e.g. from the exit rush) would override it and kick it sideways.
    const ax = await page.evaluate(
      () => document.querySelector('[data-artwall-arrow]')?.getBoundingClientRect().x ?? 0,
    );
    expect(Math.abs(ax - arrowX0)).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('#contenu')).toBeInViewport();
  // The flight runs a full second; wait for its end state marker before
  // asserting the exact landing position.
  await expect(page.locator('[data-artwall]')).not.toHaveClass(/is-flying/);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - endY)).toBeLessThanOrEqual(2);
  expect(
    await page.evaluate(() => document.documentElement.classList.contains('artwall-locked')),
  ).toBe(false);

  // Scrolling up never crosses back above the navigation: the floor
  // holds through sustained upward wheels.
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -350);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(endY - 5);
  expect(
    await page.evaluate(() => document.documentElement.classList.contains('artwall-locked')),
  ).toBe(false);

  // The brand logo is the only way back: it glides home and re-arms the
  // locked landing, with drift resuming straight away.
  await page.getByRole('banner').getByRole('link', { name: 'Atelier Limoun' }).click();
  await expect(page.locator('html')).toHaveClass(/artwall-locked/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // The landing comes back alive: drift resumes straight away on re-arm.
  await expect(page.locator('[data-artwall]')).toHaveClass(/is-drifting/, { timeout: 8000 });
});

test('refresh always lands back on the wall', async ({ page }) => {
  await page.goto('/');
  const arrow = page.locator('[data-artwall-arrow]');
  await arrow.dispatchEvent('click');
  await expect(page.locator('[data-artwall]')).not.toHaveClass(/is-flying/);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('[data-artwall]')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('html')).toHaveClass(/artwall-locked/);
});

test('logo and Accueil skip the landing straight to content', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('banner');
  const logo = banner.getByRole('link', { name: 'Atelier Limoun' }).first();
  const accueil = page.getByRole('navigation').getByRole('link', { name: 'Accueil' });
  await expect(logo).toHaveAttribute('href', '/');
  await expect(accueil).toHaveAttribute('href', '/#contenu');

  // Deep link: loads already unlocked, positioned at the content.
  await page.goto('/#contenu');
  await expect(page.locator('html')).not.toHaveClass(/artwall-locked/);
  await expect(page.locator('#contenu')).toBeInViewport();

  // Same-document hash jump while home — exactly what a logo/Accueil
  // click does (Playwright can't pre-click-scroll a locked page, so the
  // hash is set the same way the browser would): delegates to the flight.
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/artwall-locked/);
  await page.evaluate(() => {
    window.location.hash = 'contenu';
  });
  await expect(page.locator('[data-artwall]')).not.toHaveClass(/is-flying/, { timeout: 8000 });
  await expect(page.locator('html')).not.toHaveClass(/artwall-locked/);
  await expect(page.locator('#contenu')).toBeInViewport();
});

test('wall drifts diagonally when left idle', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/');
  const stage = page.locator('[data-artwall]');
  // Drift starts immediately on load; the class marks it for reduced flake.
  await expect(stage).toHaveClass(/is-drifting/, { timeout: 8000 });
  const track = stage.locator('[data-artwall-track]');
  const t1 = await track.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(600);
  const t2 = await track.evaluate((el) => getComputedStyle(el).transform);
  expect(t1).not.toBe(t2);
});
