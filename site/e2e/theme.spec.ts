import { expect, test } from '@playwright/test';

// Theme toggle (src/layouts/Base.astro): light by default, the header
// button opts into dark and the choice persists in localStorage.
test('toggle switches theme and persists across reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'atelier-dark');

  // Hidden while the #mur hero fills the screen. The wall only renders
  // when the CMS has imagery (absent on the seeded CI database), so the
  // hiding assertions run only when it did.
  if (await page.locator('[data-artwall]').count()) {
    await expect(page.getByRole('button', { name: 'Activer le mode sombre' })).toHaveClass(
      /theme-toggle-hidden/,
    );
    // The guided exit (arrow) brings it back at the top of the content,
    // without any scrolling.
    // Force: the arrow bobs by design, so it never passes Playwright's
    // stability check (same caveat as the museum nudge button).
    await page.getByRole('link', { name: 'Défiler vers le contenu' }).click({ force: true });
    await expect(page.getByRole('button', { name: 'Activer le mode sombre' })).not.toHaveClass(
      /theme-toggle-hidden/,
    );
  }

  await page.getByRole('button', { name: 'Activer le mode sombre' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
  await expect(page.getByRole('button', { name: 'Activer le mode clair' })).toBeVisible();
  // The reveal class/vars are cleaned up once the transition finishes.
  await expect(page.locator('html')).not.toHaveClass(/theme-revealing/);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
  // Scrolling down hides the cluster; nudge up (with a frame between, so
  // the rAF-throttled handler sees both deltas) so it returns for the click.
  await page.evaluate(async () => {
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise(requestAnimationFrame);
    window.scrollTo(0, window.scrollY - 200);
  });

  await page.getByRole('button', { name: 'Activer le mode clair' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'atelier-dark');
});

test('toggle colours follow the theme tokens (frosted glass)', async ({ page }) => {
  await page.goto('/toiles');
  const light = await page.locator('#theme-toggle').evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor };
  });
  await page.evaluate(() => localStorage.setItem('atelier-theme', 'dark'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
  const dark = await page.locator('#theme-toggle').evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor };
  });
  // .controls-glass resolves cream/ink tokens: light pill + dark icon by
  // day, dark pill + light icon by night, both at 40% frosted alpha.
  expect(light.color).toBe('rgb(36, 32, 29)');
  expect(dark.color).toBe('rgb(243, 237, 228)');
  expect(dark.background).not.toBe(light.background);
  expect(light.background.trim()).toMatch(/\/ 0\.4\)$/);
  expect(dark.background.trim()).toMatch(/\/ 0\.4\)$/);
});

test('controls cluster auto-hides on scroll down at any width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/toiles');
  const cluster = page.locator('#controls-cluster');
  await expect(cluster).not.toHaveClass(/controls-hidden/);

  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(cluster).toHaveClass(/controls-hidden/);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(cluster).not.toHaveClass(/controls-hidden/);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(cluster).toHaveClass(/controls-hidden/);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(cluster).not.toHaveClass(/controls-hidden/);
});

test('mur wall keeps light colours in dark mode', async ({ page }) => {
  const colours = () =>
    page.evaluate(() => {
      const stage = document.querySelector('[data-artwall]');
      const title = document.querySelector('.artwall-title');
      if (!(stage instanceof HTMLElement) || !(title instanceof HTMLElement)) return null;
      return {
        stage: getComputedStyle(stage).backgroundColor,
        title: getComputedStyle(title).color,
      };
    });
  await page.goto('/');
  // The wall only renders with imagery (folder files or a hero image);
  // seeded CI has neither, so there is nothing to pin there.
  test.skip((await page.locator('[data-artwall]').count()) === 0, 'no artwall rendered');
  const light = await colours();
  await page.evaluate(() => localStorage.setItem('atelier-theme', 'dark'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
  const dark = await colours();
  expect(dark).toEqual(light);
  expect(light?.stage).toBe('rgb(250, 247, 242)');
  expect(light?.title).toBe('rgb(36, 32, 29)');
});

test('logo restores the wall on first click after a hard load at #contenu', async ({ page }) => {
  await page.goto('/#contenu');
  // The wall only renders when the CMS has imagery (absent on the seeded
  // CI database), so there is nothing to restore there.
  test.skip((await page.locator('[data-artwall]').count()) === 0, 'no artwall rendered');
  const wall = page.locator('.artwall-scroll');
  await expect(wall).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 800));
  // One click only: restoring via replaceState('#mur') leaves :target
  // stale at #contenu, which must not keep the restored wall hidden.
  await page.locator('header a[href$="/#mur"]').click({ force: true });
  await expect(wall).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/wall-up/);
  await expect(page.locator('body')).not.toHaveClass(/is-past/);
  // Panning must actually move the track: collapsed init measured the
  // hidden unit at 0, and wrap(…, 0) pins the transform at zero.
  const trackTransform = () =>
    page.evaluate(() => {
      const track = document.querySelector('[data-artwall-track]');
      return track instanceof HTMLElement ? track.style.transform : undefined;
    });
  const size = page.viewportSize() ?? { width: 1280, height: 720 };
  await page.mouse.move(size.width / 2, size.height / 2);
  await page.mouse.wheel(300, 200);
  await page.waitForTimeout(300);
  const moved = await trackTransform();
  expect(moved).toBeTruthy();
  expect(moved).not.toBe('translate3d(0px, 0px, 0px)');
  await page.mouse.wheel(300, 200);
  await page.waitForTimeout(200);
  expect(await trackTransform()).not.toBe(moved);
  // The guided exit still completes cleanly afterwards.
  await page.getByRole('link', { name: 'Défiler vers le contenu' }).click({ force: true });
  await expect(page.locator('body')).toHaveClass(/is-past/);
  await expect(wall).toBeHidden();
});

test('toggle stays clickable on the wallpaper gallery page', async ({ page }) => {
  // /galerie headers are pointer-events:none so the wall can be dragged
  // underneath; the toggle must opt back in (global.css [data-wallpaper]).
  await page.goto('/galerie');
  await page.getByRole('button', { name: 'Activer le mode sombre' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
});

test('reduced motion flips instantly without the reveal transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  // Scrolling down hides the cluster; nudge up (with a frame between, so
  // the rAF-throttled handler sees both deltas) so it returns for the click.
  await page.evaluate(async () => {
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise(requestAnimationFrame);
    window.scrollTo(0, window.scrollY - 200);
  });
  // Dispatch: Playwright's scroll-into-view for the fixed toggle lands
  // over main content that intercepts the click point, so a real click
  // never reaches the button (hit-testing is covered by the
  // wallpaper-gallery test).
  await page.locator('#theme-toggle').dispatchEvent('click');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
  await expect(page.locator('html')).not.toHaveClass(/theme-revealing/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
});
