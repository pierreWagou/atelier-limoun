import { expect, test } from '@playwright/test';

// English plumbing only: status, document lang, a rendered heading and a
// clean console. Editorial copy (CMS fields, UI strings) is owner-edited
// weekly and must never gate these specs.
for (const route of ['/en/contact', '/en/galerie']) {
  test(`${route} renders with English plumbing`, async ({ page }) => {
    const pageErrors: Error[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
}
