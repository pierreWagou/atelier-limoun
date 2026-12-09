import { chromium } from '@playwright/test';

const b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
  await p.goto('http://localhost:4321/toiles', { waitUntil: 'networkidle' });
  const book = p.locator('[data-livreor]');
  await book.scrollIntoViewIfNeeded();
  await p.waitForTimeout(1500);
  await p.locator('[data-book-nav="next"]').click();
  await p.waitForTimeout(1200);
  console.log('spread:', JSON.stringify(await p.locator('[data-book-count]').textContent()));
  await p.locator('[data-book-nav="prev"]').click();
  await p.waitForTimeout(400);
  await book.screenshot({ path: 'test-results/ours-closing2.png' });
  console.log('mid-close, errors:', JSON.stringify(errs));
  await p.close();
} finally {
  await b.close();
}
