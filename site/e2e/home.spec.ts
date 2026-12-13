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

test('wall pins for one viewport, then scroll hands off to content', async ({ page }) => {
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
  // Reserve check: the scrollbar gutter must keep the viewport width
  // exactly still while content moves beneath the pinned wall.
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter),
  ).toBe('stable');
  const titleX0 = await page.evaluate(
    () => document.querySelector('.artwall-copy h1')?.getBoundingClientRect().x ?? 0,
  );
  const endY = await page.evaluate(() => document.querySelector('header')?.offsetTop ?? 0);
  // A quarter down: the stage is still pinned to the viewport top, the
  // copy is mid-exit — a pure function of scroll position.
  await page.evaluate(
    (y) => window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }),
    endY / 4,
  );
  await page.waitForFunction(() => {
    const copy = document.querySelector('.artwall-copy');
    if (!(copy instanceof HTMLElement)) return false;
    const op = parseFloat(getComputedStyle(copy).opacity);
    return op > 0 && op < 1;
  });
  const pinnedTop = await stage.evaluate((el) => el.getBoundingClientRect().top);
  expect(Math.abs(pinnedTop)).toBeLessThanOrEqual(1);
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(120);
    const x = await page.evaluate(
      () => document.querySelector('.artwall-copy h1')?.getBoundingClientRect().x ?? 0,
    );
    expect(Math.abs(x - titleX0)).toBeLessThanOrEqual(1);
  }
  // The arrow is the guided way down: a real (forced) click starts a
  // deliberate one-second glide — measurably slower than an instant jump.
  // On arrival the landing leaves the document, so the scrollbar maps the
  // content alone with its thumb at the top.
  const t0 = Date.now();
  await arrow.click({ force: true });
  await expect(page.locator('#contenu')).toBeInViewport();
  await page.waitForFunction(() => document.body.classList.contains('is-past'), null, {
    timeout: 8000,
  });
  await page.waitForFunction(() => window.scrollY <= 8, null, { timeout: 8000 });
  expect(Date.now() - t0).toBeGreaterThan(500);
  expect(new URL(page.url()).hash).toBe('#contenu');
  await expect(page.locator('.artwall-scroll')).toBeHidden();
  // One-way trip: sustained upward wheels stay floored at the content top
  // and never bring the wall back.
  await page.mouse.move(720, 700);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -400);
  await page.waitForFunction(() => window.scrollY <= 8, null, { timeout: 8000 });
  await expect(page.locator('.artwall-scroll')).toBeHidden();
  // ...until the logo takes us back: wall restored, jump to the top.
  await page.getByRole('banner').getByRole('link', { name: 'Atelier Limoun' }).first().click();
  await expect(page.locator('[data-artwall]')).toBeInViewport();
  await page.waitForFunction(() => window.scrollY <= 2, null, { timeout: 8000 });
  expect(new URL(page.url()).hash).toBe('#mur');
  // Fresh landing, fresh drift: the wall strolls straight away like on load.
  await expect(page.locator('[data-artwall]')).toHaveClass(/is-drifting/, { timeout: 8000 });
});

test('refresh preserves scroll position instead of blanking', async ({ page }) => {
  await page.goto('/#contenu');
  await expect(page.locator('#contenu')).toBeInViewport();
  await page.reload({ waitUntil: 'networkidle' });
  // Collapsed landing restores collapsed: at the content, wall gone.
  await page.waitForFunction(() => document.body.classList.contains('is-past'), null, {
    timeout: 8000,
  });
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(8);
  await expect(page.locator('.artwall-scroll')).toBeHidden();
  await expect(page.locator('#contenu')).toBeInViewport();
});

test('logo and Accueil skip the landing straight to content', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('banner');
  const logo = banner.getByRole('link', { name: 'Atelier Limoun' }).first();
  const accueil = page.getByRole('navigation').getByRole('link', { name: 'Accueil' });
  await expect(logo).toHaveAttribute('href', '/#mur');
  await expect(accueil).toHaveAttribute('href', '/#contenu');

  // Deep link: loads already positioned at the content, wall gone.
  await page.goto('/#contenu');
  await expect(page.locator('#contenu')).toBeInViewport();
  await expect(page.locator('.artwall-scroll')).toBeHidden();

  // Same-document hash jump while home collapses the landing too.
  await page.goto('/');
  await page.evaluate(() => {
    window.location.hash = 'contenu';
  });
  await expect(page.locator('#contenu')).toBeInViewport();
  await expect(page.locator('.artwall-scroll')).toBeHidden();

  // The logo is the way back up: restores the wall, jump to the top.
  await page.goto('/#contenu');
  await banner.getByRole('link', { name: 'Atelier Limoun' }).first().click();
  await expect(page.locator('[data-artwall]')).toBeInViewport();
  await expect
    .poll(async () => page.evaluate(() => window.scrollY), { timeout: 8000 })
    .toBeLessThanOrEqual(2);
});

test('wall pans with arrow keys when focused', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('[data-artwall]');
  await stage.focus();
  const track = stage.locator('[data-artwall-track]');
  const t1 = await track.evaluate((el) => getComputedStyle(el).transform);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  const t2 = await track.evaluate((el) => getComputedStyle(el).transform);
  expect(t1).not.toBe(t2);
  // The widget captures arrows, never the page scroll.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('wheel pans the wall instead of scrolling on the hero', async ({ page }) => {
  await page.goto('/');
  const track = page.locator('[data-artwall-track]');
  const pos = () =>
    track.evaluate((el) => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return { x: m.m41, y: m.m42 };
    });
  const t1 = await pos();
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 400);
  await page.mouse.wheel(160, 0);
  await page.waitForTimeout(200);
  // The page never leaves the top: only the arrow goes down.
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  // Far beyond anything the idle drift covers in 200ms: the wheel moved it.
  const t2 = await pos();
  expect(Math.abs(t2.x - t1.x) + Math.abs(t2.y - t1.y)).toBeGreaterThan(50);
  // Fast-flick flood: no burst of wheel events, however large, scrolls the
  // page while the wall is present — the old rect guard could release
  // mid-gesture on mobile URL-bar show/hide; the state rule cannot.
  for (let i = 0; i < 50; i++) await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  await expect(page.locator('.artwall-scroll')).toBeVisible();
  // Same with the cursor parked over the scrollbar gutter: those wheels
  // target outside the stage, so only a window-level listener catches them.
  // (x derived from the viewport — Playwright defaults to 1280 wide.)
  const gutterX = await page.evaluate(() => window.innerWidth - 7);
  await page.mouse.move(gutterX, 450);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  await expect(page.locator('.artwall-scroll')).toBeVisible();
  // Same deal mid-pin: after a keyboard scroll the wall is still present,
  // so the wheel still pans instead of leaving.
  const mid = await page.evaluate(() => document.querySelector('header')?.offsetTop ?? 1800);
  await page.evaluate((y) => window.scrollTo({ top: y / 4, behavior: 'instant' }), mid);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(200);
  const pinned = await page.evaluate(() => window.scrollY);
  expect(Math.abs(pinned - mid / 4)).toBeLessThanOrEqual(2);
  const t3 = await pos();
  expect(Math.abs(t3.x - t2.x) + Math.abs(t3.y - t2.y)).toBeGreaterThan(50);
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
