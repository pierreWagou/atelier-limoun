import { expect, test } from '@playwright/test';

test('home renders hero and livre d’or', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/');

  // Two h1s coexist by design: the locked wall landing carries its own
  // title, and the document's content hero carries the page h1. Scope to
  // main so the assertion targets the document heading.
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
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

test('wall locks the document: wheels pan, arrow exits', async ({ page }) => {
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
  // Reserve check: the scrollbar gutter keeps the viewport width exactly
  // still when the lock toggles the scrollbar off and on.
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter),
  ).toBe('stable');
  // The lock: the document cannot scroll while the wall is up, so no
  // input — however fast — moves the title; wheels only pan the tiles.
  await expect
    .poll(() => page.evaluate(() => document.body.classList.contains('wall-up')))
    .toBe(true);
  await page.mouse.move(720, 450);
  for (let i = 0; i < 50; i++) await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  await expect(page.locator('.artwall-scroll')).toBeVisible();
  // The arrow is the guided way down: a real (forced) click runs a
  // deliberate one-second rush plus sheet travel — measurably slower
  // than an instant jump. The wall then leaves the document, so the
  // scrollbar maps the content alone with its thumb at the top.
  const t0 = Date.now();
  await arrow.click({ force: true });
  await expect(page.locator('#contenu')).toBeInViewport();
  // No hard cut: mid-exit the wall is still riding up while the site's
  // top is already rising behind it — an overlap state a display:none
  // swap could never produce.
  await page.waitForFunction(
    () => {
      const wall = document.querySelector('[data-artwall]');
      const head = document.querySelector('#contenu');
      if (!(wall instanceof HTMLElement) || !(head instanceof HTMLElement)) return false;
      const r = wall.getBoundingClientRect();
      return (
        !document.body.classList.contains('is-past') &&
        r.top < window.innerHeight &&
        head.getBoundingClientRect().top < window.innerHeight
      );
    },
    null,
    { timeout: 8000 },
  );
  await page.waitForFunction(() => document.body.classList.contains('is-past'), null, {
    timeout: 8000,
  });
  await page.waitForFunction(() => window.scrollY <= 8, null, { timeout: 8000 });
  expect(Date.now() - t0).toBeGreaterThan(500);
  expect(new URL(page.url()).hash).toBe('#contenu');
  await expect(page.locator('.artwall-scroll')).toBeHidden();
  // Past the landing the page is ordinary: upward wheels stay at the
  // content top and never bring the wall back.
  await page.mouse.move(720, 700);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -400);
  await page.waitForFunction(() => window.scrollY <= 8, null, { timeout: 8000 });
  await expect(page.locator('.artwall-scroll')).toBeHidden();
  // ...until the logo takes us back: wall restored and re-locked.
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
  // The page never leaves the top: wheels only pan, the arrow or
  // page-scroll keys go down.
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  // Far beyond anything the idle drift covers in 200ms: the wheel moved it.
  const t2 = await pos();
  expect(Math.abs(t2.x - t1.x) + Math.abs(t2.y - t1.y)).toBeGreaterThan(50);
  // Fast-flick flood: no burst of wheel events, however large, moves the
  // page while the wall is up — structurally, not just by prevention.
  for (let i = 0; i < 50; i++) await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  await expect(page.locator('.artwall-scroll')).toBeVisible();
  // Same with the cursor parked over the scrollbar gutter: those wheels
  // target outside the stage, so only a window-level listener pans them.
  // (x derived from the viewport — Playwright defaults to 1280 wide.)
  const gutterX = await page.evaluate(() => window.innerWidth - 7);
  await page.mouse.move(gutterX, 450);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  await expect(page.locator('.artwall-scroll')).toBeVisible();
});

test('page-scroll keys leave through the guided exit', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-artwall]')).toBeVisible();
  // The lock eats native scrolling, so the key must drive the exit.
  const t0 = Date.now();
  await page.keyboard.press('Space');
  await expect(page.locator('#contenu')).toBeInViewport();
  await page.waitForFunction(() => document.body.classList.contains('is-past'), null, {
    timeout: 8000,
  });
  expect(Date.now() - t0).toBeGreaterThan(500);
  expect(new URL(page.url()).hash).toBe('#contenu');
  await expect(page.locator('.artwall-scroll')).toBeHidden();
});

test('a second finger never hijacks the drag', async ({ page }) => {
  await page.goto('/');
  const viewport = page.locator('[data-artwall-viewport]');
  await expect(page.locator('[data-artwall]')).toBeVisible();
  const pos = () =>
    page.locator('[data-artwall-track]').evaluate((el) => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return { x: m.m41, y: m.m42 };
    });
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const pointer = (type: string, id: number, x: number, y: number) =>
    viewport.evaluate(
      (el, [t, i, cx, cy]) =>
        el.dispatchEvent(
          new PointerEvent(t, {
            pointerId: i,
            clientX: cx,
            clientY: cy,
            bubbles: true,
            cancelable: true,
          }),
        ),
      [type, id, x, y] as const,
    );
  const p0 = await pos();
  // First finger owns the drag (and stops the idle drift).
  await pointer('pointerdown', 7, 720, 450);
  await page.waitForTimeout(100);
  // Second finger appears far away and thrashes: interleaved positions
  // used to poison the deltas and slingshot the wall on release.
  await pointer('pointerdown', 8, 200, 200);
  await pointer('pointermove', 8, 900, 300);
  await pointer('pointermove', 8, 200, 700);
  await pointer('pointermove', 8, 1000, 800);
  await page.waitForTimeout(100);
  expect(dist(p0, await pos())).toBeLessThan(120);
  // The driver still pans.
  await pointer('pointermove', 7, 680, 450);
  await pointer('pointermove', 7, 640, 450);
  await pointer('pointermove', 7, 600, 450);
  await page.waitForTimeout(100);
  const driven = dist(p0, await pos());
  expect(driven).toBeGreaterThan(30);
  expect(driven).toBeLessThan(500);
  // Passenger lifting first changes nothing: still dragging.
  await pointer('pointerup', 8, 1000, 800);
  await expect(page.locator('[data-artwall]')).toHaveClass(/is-dragging/);
  // Release: momentum stays bounded instead of slingshotting.
  await pointer('pointerup', 7, 600, 450);
  let maxStep = 0;
  let prev = await pos();
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(50);
    const cur = await pos();
    maxStep = Math.max(maxStep, Math.min(dist(prev, cur), 3000 - dist(prev, cur)));
    prev = cur;
  }
  expect(maxStep).toBeLessThan(400);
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

// Regression: arriving at /#contenu from another page must land at the
// content top instantly — no smooth hash-scroll toward the header that
// sits below the wall, and no stranded mid-page offset after collapse.
test('Accueil from a scrolled page lands at the content top, no scroll drift', async ({ page }) => {
  await page.goto('/contact');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole('link', { name: 'Accueil' }).click();
  await expect(page.locator('.artwall-scroll')).toBeHidden({ timeout: 8000 });
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.body.classList.contains('is-past'))).toBe(true);
});
