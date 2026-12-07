// @ts-check
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://atelier-limoun.fr',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
