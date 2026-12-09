import { expect, test } from '@playwright/test';

test('toiles page renders steps and two formules', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/toiles');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Toiles');
  await expect(page.getByRole('heading', { name: 'Fonctionnement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Formules' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Détails pratiques' })).toBeVisible();
  const detailsSection = page.getByRole('region', { name: 'Détails pratiques' });
  await expect(detailsSection.getByRole('heading', { level: 3 })).toHaveCount(2);
  await expect(page.getByRole('heading', { name: "Les mots d'amour" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('papeterie page renders three formules', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/papeterie');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Papeterie de mariage');
  await expect(page.getByRole('heading', { name: 'Fonctionnement' })).toBeVisible();
  const formuleSection = page.getByRole('region', { name: 'Formules' });
  await expect(formuleSection.getByRole('heading', { level: 3 })).toHaveCount(3);
  expect(pageErrors).toEqual([]);
});

test('nav uses the short label while the page shows the full title', async ({ page }) => {
  await page.goto('/papeterie');

  const nav = page.getByRole('navigation', { name: 'Principal' });
  await expect(nav.getByRole('link', { name: 'Papeterie' })).toHaveAttribute('href', '/papeterie');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Papeterie de mariage');
});

test('nav falls back to the title when no short label is set', async ({ page }) => {
  await page.goto('/toiles');

  const nav = page.getByRole('navigation', { name: 'Principal' });
  await expect(nav.getByRole('link', { name: 'Toiles' })).toHaveAttribute('href', '/toiles');
});
