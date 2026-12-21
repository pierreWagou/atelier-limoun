// @ts-check
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://atelierlimoun.fr',
  // Static by default; the draft preview route opts out per-page
  // (`export const prerender = false` in src/pages/preview.astro).
  // Standalone Node serves both the static files and that one SSR route —
  // see site/Dockerfile (node runtime, not nginx).
  adapter: node({ mode: 'standalone' }),
  server: { host: true },
  // French stays unprefixed; English lives under /en/ (same domain).
  i18n: {
    defaultLocale: 'fr',
    locales: ['fr', 'en'],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      // No sitemap i18n alternates: slugs differ per locale (/toiles vs
      // /en/paintings), which the plugin cannot pair up. The HTML
      // hreflang tags in Base.astro carry the alternates instead.
      // Draft preview (secret-gated, 404s publicly) and the legal notice
      // (noindex, both locales) must never be advertised to crawlers.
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
