import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

export default withMermaid(
  defineConfig({
    title: 'Atelier Limoun',
    description: 'Showcase website for a craft atelier — content editing and operations docs',
    base: process.env.VITEPRESS_BASE ?? '/',
    // GitHub file-path links are dead as docs routes; ignore those only.
    ignoreDeadLinks: [/README/, /docs\/deploy/, /AGENTS/],
    vite: {
      server: { port: 5176 },
    },
    themeConfig: {
      nav: [
        { text: 'Accueil', link: '/' },
        { text: "Guide d'édition", link: '/edit' },
        { text: 'Stack', link: '/stack' },
        { text: 'Design', link: '/design' },
        { text: 'SEO', link: '/seo' },
        { text: 'Deployment', link: '/deploy' },
        { text: 'Infrastructure', link: '/infrastructure' },
      ],
      socialLinks: [{ icon: 'github', link: 'https://github.com/pierreWagou/atelier-limoun' }],
      footer: {
        message: 'Private — all rights reserved.',
        copyright: 'Copyright © 2026 Pierre Romon',
      },
    },
    head: [
      [
        'link',
        {
          rel: 'icon',
          type: 'image/png',
          sizes: '32x32',
          href: `${process.env.VITEPRESS_BASE ?? '/'}favicon-32x32.png`,
        },
      ],
    ],
  }),
);
