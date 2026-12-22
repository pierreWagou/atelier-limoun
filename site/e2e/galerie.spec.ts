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

test('recenter button nudges while a painting is focused', async ({ page }) => {
  await page.goto('/galerie');
  const reset = page.getByRole('button', { name: 'Recentrer' });
  await expect(reset).not.toHaveClass(/is-nudging/);

  await page.locator('[data-museum-open]').first().click();
  await expect(reset).toHaveClass(/is-nudging/);
  const animationName = await reset.evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toBe('museum-nudge');

  // Force: the infinite nudge animation never lets Playwright's stability
  // check pass — and that animation is precisely what's under test.
  await reset.click({ force: true });
  await expect(reset).not.toHaveClass(/is-nudging/);
});

test('recenter icon grows on hover', async ({ page }) => {
  await page.goto('/galerie');
  const reset = page.getByRole('button', { name: 'Recentrer' });
  const iconTransform = () =>
    reset.evaluate((el) => {
      const svg = el.querySelector('svg');
      return svg ? getComputedStyle(svg).transform : 'none';
    });
  await expect.poll(iconTransform).not.toContain('1.18');
  await reset.hover();
  await expect.poll(iconTransform).toContain('1.18');
});

test('recenter button does not animate under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/galerie');
  const reset = page.getByRole('button', { name: 'Recentrer' });
  await page.locator('[data-museum-open]').first().click();
  await expect(reset).toHaveClass(/is-nudging/);
  const animationName = await reset.evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toBe('none');
});

test('focusing a painting collapses header and footer, reset restores them', async ({ page }) => {
  await page.goto('/galerie');
  const header = page.locator('body > header');
  const footer = page.locator('body > footer');
  await expect(header).toBeVisible();
  await expect(footer).toBeVisible();
  const piece = page.locator('[data-museum-piece="0"]');
  const pieceHeightBefore = await piece.evaluate((el) => el.getBoundingClientRect().height);

  await page.locator('[data-museum-open]').first().click();
  await expect(page.locator('html')).toHaveClass(/museum-focused/);
  await expect(header).toBeHidden();
  await expect(footer).toBeHidden();
  // Whole bars slide off-canvas (never sliced): header fully above the
  // viewport, footer fully below it.
  await expect
    .poll(async () => header.evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(0);
  await expect
    .poll(async () => footer.evaluate((el) => el.getBoundingClientRect().top))
    .toBeGreaterThanOrEqual(await page.evaluate(() => innerHeight));
  // The freed chrome enlarges the camera's free zone, so the focused
  // painting itself renders larger (settles after collapse + flight).
  await expect
    .poll(async () => piece.evaluate((el) => el.getBoundingClientRect().height))
    .toBeGreaterThan(pieceHeightBefore + 100);

  await page.getByRole('button', { name: 'Recentrer' }).click({ force: true });
  // Chrome redeploys only once the unzoom flight has landed: right after
  // the click the focusing class (and hidden chrome) are still in place.
  await expect(page.locator('html')).toHaveClass(/museum-focused/);
  await expect(header).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/museum-focused/);
  await expect(header).toBeVisible();
  await expect(footer).toBeVisible();
});

test('legacy galerie detail URLs redirect to the mosaic', async ({ page }) => {
  await page.goto('/galerie/exemple-de-galerie');
  await expect(page).toHaveURL(/\/galerie$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Galerie' })).toBeVisible();
});

test('legacy English galerie detail URLs redirect to the English mosaic', async ({ page }) => {
  await page.goto('/en/galerie/sample-gallery');
  await expect(page).toHaveURL(/\/en\/galerie$/);
});
