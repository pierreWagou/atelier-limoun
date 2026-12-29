import { defineConfig } from '@playwright/test';

const port = process.env.E2E_PORT ?? '4321';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'node ./dist/server/entry.mjs',
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    env: {
      PATH: process.env.PATH ?? '',
      PORT: port,
      PREVIEW_SECRET: 'e2e-preview-secret',
      ...(process.env.STRAPI_PREVIEW_TOKEN
        ? { STRAPI_PREVIEW_TOKEN: process.env.STRAPI_PREVIEW_TOKEN }
        : {}),
    },
  },
});
