import type { StrapiApp } from '@strapi/strapi/admin';

export default {
  config: {
    // Hide tutorial videos: the admin is edited by a non-technical owner,
    // not by developers discovering Strapi.
    tutorials: false,
    // Hide the "new Strapi release" banner: upgrades are handled in code.
    notifications: {
      releases: false,
    },
  },
  bootstrap(_app: StrapiApp) {},
};
