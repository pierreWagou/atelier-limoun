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
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

  await page.getByRole('button', { name: 'Activer le mode clair' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'atelier-dark');
});

test('toggle colours adapt to the theme', async ({ page }) => {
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
  // Light: cream pill, ink icon. Dark: inverted (ink pill, cream icon).
  // Background compared semantically (differs, same 0.7 alpha): the exact
  // computed serialization (oklab precision, rgb vs oklab) varies across
  // Chromium versions, which broke CI while passing locally.
  expect(light.color).toBe('rgb(36, 32, 29)');
  expect(dark.color).toBe('rgb(250, 247, 242)');
  expect(dark.background).not.toBe(light.background);
  expect(dark.background.trim()).toMatch(/0\.7\)$/);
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
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole('button', { name: 'Activer le mode sombre' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
  await expect(page.locator('html')).not.toHaveClass(/theme-revealing/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'atelier-dark');
});
