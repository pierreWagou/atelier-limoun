// @ts-check
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://atelier-limoun.fr',
  vite: {
    plugins: [tailwindcss()],
  },
});
