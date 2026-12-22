import { expect, test } from '@playwright/test';

test('home exposes canonical, social tags and JSON-LD', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/$/);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'fr_FR');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', /\/$/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveCount(1);
  const jsonLd = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(jsonLd).toContain('Atelier Limoun');

  // The SERP title must stay keyword-sized — never the description verbatim.
  const title = await page.title();
  expect(title.length).toBeLessThanOrEqual(80);
  expect(title).not.toContain('…');
  // Exactly one document h1 (the dev toolbar injects its own — exclude it).
  const h1Count = await page.evaluate(
    () =>
      document.querySelectorAll('h1').length -
      document.querySelectorAll('astro-dev-toolbar h1').length,
  );
  expect(h1Count).toBe(1);
});

test('every public page carries a unique, substantive description', async ({ page }) => {
  const descriptions = new Map<string, string>();
  for (const url of ['/', '/toiles', '/papeterie', '/contact', '/a-propos', '/galerie']) {
    await page.goto(url);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`${url === '/' ? '' : url}/?$`),
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
    const description =
      (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
    expect(description, `description on ${url}`).toBeTruthy();
    expect(description.length, `description length on ${url}`).toBeGreaterThanOrEqual(50);
    descriptions.set(url, description);
  }
  expect(new Set(descriptions.values()).size).toBe(descriptions.size);
});

test('JSON-LD sameAs only contains profile URLs', async ({ page }) => {
  await page.goto('/');
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const business = blocks
    .map((block) => JSON.parse(block) as Record<string, unknown>)
    .find((data) => data['@type'] === 'LocalBusiness');
  const sameAs = (business?.sameAs as string[] | undefined) ?? [];
  for (const url of sameAs) expect(url).toMatch(/^https?:\/\//);
});

test('english pages carry lang, hreflang and a working switcher', async ({ page }) => {
  const response = await page.goto('/en/');
  test.skip(!response?.ok(), 'no english home in this seed');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/en\/$/);
  const alternates = page.locator('link[rel="alternate"][hreflang]');
  await expect(alternates).toHaveCount(3);
  const frAlternate = page.locator('link[rel="alternate"][hreflang="fr"]');
  await expect(frAlternate).toHaveAttribute('href', /\/$/);
  const switcherFr = page.locator('a[hreflang="fr"]');
  await expect(switcherFr).toHaveAttribute('href', '/');

  // Slug pages: the switcher must land on the French slug, not a 404.
  const service = await page.goto('/en/paintings');
  test.skip(!service?.ok(), 'no english paintings page in this seed');
  await expect(page.locator('a[hreflang="fr"]')).toHaveAttribute('href', '/toiles');
  await expect(page.locator('link[rel="alternate"][hreflang="fr"]')).toHaveAttribute(
    'href',
    /\/toiles$/,
  );
});

test('wrong-locale slug guesses redirect to the matching page', async ({ page }) => {
  await page.goto('/en/papeterie');
  await expect(page).toHaveURL(/\/en\/stationery$/);
  await page.goto('/stationery');
  await expect(page).toHaveURL(/\/papeterie$/);
});

test('legal notice is noindexed when present', async ({ page }) => {
  const response = await page.goto('/mentions-legales');
  test.skip(!response?.ok(), 'no legal page in this seed');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('robots and sitemap are served', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  const robotsBody = await robots.text();
  expect(robotsBody).toContain('Allow: /');
  expect(robotsBody).toContain('sitemap-index.xml');

  const sitemap = await request.get('/sitemap-index.xml');
  // `astro dev` doesn't emit the sitemap (build artifact only): nothing to
  // assert locally. CI builds the site first, so there it always runs.
  test.skip(!sitemap.ok(), 'no sitemap served by the dev server');
  const sitemapBody = await sitemap.text();
  expect(sitemapBody).toContain('sitemap-0.xml');

  const pages = await request.get('/sitemap-0.xml');
  expect(pages.ok()).toBe(true);
  const pagesBody = await pages.text();
  expect(pagesBody).toContain('/toiles');
  expect(pagesBody).not.toContain('/preview');
  expect(pagesBody).not.toContain('/mentions-legales');
  expect(pagesBody).not.toContain('/legal-notice');
});
