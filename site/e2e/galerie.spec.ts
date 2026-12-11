import { expect, test } from '@playwright/test';

test('galerie index shows every photo in one mosaic', async ({ page }) => {
  await page.goto('/galerie');
  await expect(page.getByRole('heading', { level: 1, name: 'Galerie' })).toBeVisible();
  await expect(page.locator('ul img').first()).toBeVisible();
});

test('legacy galerie detail URLs 404', async ({ page }) => {
  await page.goto('/galerie/exemple-de-galerie');
  await expect(page.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeVisible();
});
