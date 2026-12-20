import { expect, test } from '@playwright/test';

test('galerie index hangs every photo on the museum wall', async ({ page }) => {
  await page.goto('/galerie');
  await expect(page.getByRole('heading', { level: 1, name: 'Galerie' })).toBeVisible();
  await expect(page.locator('ul img').first()).toBeVisible();
});

test('wallpaper follows the museum camera', async ({ page }) => {
  await page.goto('/galerie');
  const viewport = page.locator('[data-museum-viewport]');
  await expect(viewport).toHaveClass(/is-live/);

  const wallpaperX = () =>
    page.evaluate(() => document.body.style.getPropertyValue('--wallpaper-x'));
  const before = await wallpaperX();
  expect(before).not.toBe('');

  await viewport.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(wallpaperX).not.toBe(before);
});

test('legacy galerie detail URLs 404', async ({ page }) => {
  await page.goto('/galerie/exemple-de-galerie');
  await expect(page.getByRole('heading', { level: 1, name: '404' })).toBeVisible();
});
