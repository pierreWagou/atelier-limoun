import { expect, test } from '@playwright/test';

test('toiles page renders steps and two formules', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/toiles');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Toiles');
  await expect(page.getByRole('heading', { name: 'Fonctionnement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Formules' })).toBeVisible();
  await expect(page.getByRole('heading', { name: "Les mots d'amour" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('papeterie page renders three formules', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/papeterie');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Papeterie');
  await expect(page.getByRole('heading', { name: 'Fonctionnement' })).toBeVisible();
  const formuleSection = page.getByRole('region', { name: 'Formules' });
  await expect(formuleSection.getByRole('heading', { level: 3 })).toHaveCount(3);
  expect(pageErrors).toEqual([]);
});
