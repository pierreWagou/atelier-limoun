import { expect, test } from '@playwright/test';

test('home renders hero and livre d’or', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/');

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
