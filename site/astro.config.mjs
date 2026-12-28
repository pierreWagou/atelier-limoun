import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { SLUG_PAIRS } from './src/lib/i18n.ts';

const slugRedirects = Object.fromEntries(
  Object.entries(SLUG_PAIRS).flatMap(([fr, en]) => [
    [`/en/${fr}`, `/en/${en}`],
    [`/${en}`, `/${fr}`],
  ]),
);

export default defineConfig({
  site: 'https://atelierlimoun.fr',
  redirects: slugRedirects,

  adapter: node({ mode: 'standalone' }),
  server: { host: true },

  i18n: {
    defaultLocale: 'fr',
    locales: ['fr', 'en'],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      filter: (page) =>
        !page.includes('/preview') &&
        !page.includes('/mentions-legales') &&
        !page.includes('/legal-notice') &&
        !page.endsWith('/404/') &&
        !page.endsWith('/404'),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
