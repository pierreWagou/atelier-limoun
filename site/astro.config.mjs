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
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
