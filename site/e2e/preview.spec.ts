import { expect, test } from '@playwright/test';

// Draft preview route (src/pages/preview.astro): gating + published-mode
// rendering. Draft mode needs STRAPI_PREVIEW_TOKEN at runtime, which CI
// never sets — covered manually, not here. PREVIEW_SECRET must match the
// webServer env in playwright.config.ts.
const SECRET = 'e2e-preview-secret';
const preview = (url: string, secret = SECRET, status = 'published') =>
  `/preview?url=${encodeURIComponent(url)}&secret=${secret}&status=${status}`;

test('preview rejects a wrong or missing secret', async ({ page }) => {
  await page.goto(preview('/', 'wrong-secret'), { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('introuvable');

  await page.goto('/preview?url=/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('introuvable');
});

test('preview rejects an external url', async ({ page }) => {
  await page.goto(preview('https://evil.example/'), { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('introuvable');
});

test('preview renders the published home without the draft banner', async ({ page }) => {
  const response = await page.goto(preview('/'), { waitUntil: 'domcontentloaded' });
  expect(response?.headers()['x-robots-tag']).toContain('noindex');
  await expect(page.getByRole('heading', { name: 'Prestations' })).toBeVisible();
  await expect(page.getByText('Aperçu brouillon')).toHaveCount(0);
});

test('preview renders a published prestation slug', async ({ page }) => {
  await page.goto(preview('/toiles'), { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Aperçu brouillon')).toHaveCount(0);
});

test('preview navigation stays in preview mode', async ({ page }) => {
  await page.goto(preview('/'), { waitUntil: 'domcontentloaded' });
  await page.getByRole('navigation').getByRole('link', { name: 'Contact' }).click();
  await expect(page).toHaveURL(/\/preview\?url=%2Fcontact/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Parlez-moi');
});

test('preview hash links resolve to the underlying page', async ({ page }) => {
  await page.goto(preview('/toiles'), { waitUntil: 'domcontentloaded' });
  await page.getByRole('navigation').getByRole('link', { name: 'Accueil' }).click();
  await expect(page).toHaveURL(/\/preview\?url=%2F&/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
