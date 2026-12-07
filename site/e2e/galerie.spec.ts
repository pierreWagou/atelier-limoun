import { expect, test } from '@playwright/test';

test('galerie index lists the seeded entry', async ({ page }) => {
  await page.goto('/galerie');
  await expect(page.getByRole('heading', { level: 1, name: 'Galerie' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Exemple de galerie/ })).toBeVisible();
});

test('galerie detail page renders', async ({ page }) => {
  await page.goto('/galerie/exemple-de-galerie');
  await expect(page.getByRole('heading', { level: 1, name: 'Exemple de galerie' })).toBeVisible();
});

test('navigation between index and detail works', async ({ page }) => {
  await page.goto('/galerie');
  await page.getByRole('link', { name: /Exemple de galerie/ }).click();
  await expect(page).toHaveURL(/\/galerie\/exemple-de-galerie$/);
});
