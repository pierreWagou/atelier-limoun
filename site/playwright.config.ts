import { defineConfig } from '@playwright/test';

// E2E_PORT lets a local run target a fresh production server without
// touching the process-compose dev servers on :4321 (e.g. `E2E_PORT=4322`).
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
    // Serve the production build (standalone Node: static pages + the SSR
    // /preview route) in the foreground. Requires Strapi on :1337 + a build.
    // PREVIEW_SECRET here must match the test value in e2e/preview.spec.ts;
    // pass STRAPI_PREVIEW_TOKEN in the environment to also cover drafts.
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
