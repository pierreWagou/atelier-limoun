import { expect, test } from '@playwright/test';

test('home renders hero and recent galerie', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Donner vie à votre plus belle histoire' }),
  ).toBeVisible();
  const galerie = page.getByRole('region', { name: 'Galerie' });
  await expect(galerie.getByRole('heading', { level: 2 })).toContainText(
    'Découvrez leurs histoires',
  );
  await expect(galerie.getByRole('link', { name: /Exemple de galerie/ })).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test('home shows prestation cards and contact CTA', async ({ page }) => {
  await page.goto('/');

  const prestations = page.getByRole('region', { name: 'Prestations' });
  await expect(page.getByRole('heading', { name: 'Prestations' })).toBeVisible();
  await expect(prestations.getByRole('link', { name: /Toiles/ })).toBeVisible();
  await expect(prestations.getByRole('link', { name: /Papeterie/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Une question ?' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Contact' })
      .getByRole('link', { name: 'Parlons de votre projet' }),
  ).toHaveAttribute('href', '/contact');
});

test('contact page is reachable from the CTA', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Contact' })
    .getByRole('link', { name: 'Parlons de votre projet' })
    .click();
  await expect(page).toHaveURL('/contact');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Parlez-moi de votre projet');
});

test('global contact info is shown in the footer', async ({ page }) => {
  await page.goto('/');
  const mailLink = page.getByRole('contentinfo').getByRole('link', { name: /@/ });
  await expect(mailLink).toBeVisible();
  await expect(mailLink).toHaveAttribute('href', /^mailto:/);
});

test('header shows the site brand (logo image or name)', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Atelier Limoun' }),
  ).toBeVisible();
});

test('head declares favicon, touch icon and theme color', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#theme-icon')).toHaveAttribute('href', '/favicon-light.png');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#faf7f2');
});

test('favicon follows the OS color scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('#theme-icon')).toHaveAttribute('href', '/favicon-dark.png');
});

test('footer shows the social links with icons', async ({ page }) => {
  await page.goto('/');
  const instagram = page.getByRole('contentinfo').getByRole('link', { name: 'Instagram' });
  await expect(instagram).toBeVisible();
  await expect(instagram).toHaveAttribute('href', 'https://instagram.com/atelier.limoun');
});
