import type { Core } from '@strapi/strapi';
import { contentPathname, docSlug } from '../src/api/shared/frontend-urls';

const PREVIEWABLE_UIDS = [
  'api::page.page',
  'api::gallery.gallery',
  'api::service.service',
  'api::home.home',
  'api::contact.contact',
  'api::global.global',
];

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Admin => {
  const clientUrl = env('CLIENT_URL', 'https://atelierlimoun.localhost');
  const previewSecret = env('PREVIEW_SECRET', '');
  // Non-null assertions with justification (not throwing helpers): Strapi
  // loads this config at Docker build time, where secrets are correctly
  // absent — a throw would break `strapi build`. Dokploy injects the real
  // values at runtime.
  return {
    auth: {
      // biome-ignore lint/style/noNonNullAssertion: evaluated at Strapi build time without secrets
      secret: env('ADMIN_JWT_SECRET')!,
    },
    apiToken: {
      // biome-ignore lint/style/noNonNullAssertion: evaluated at Strapi build time without secrets
      salt: env('API_TOKEN_SALT')!,
    },
    transfer: {
      token: {
        // biome-ignore lint/style/noNonNullAssertion: evaluated at Strapi build time without secrets
        salt: env('TRANSFER_TOKEN_SALT')!,
      },
    },
    secrets: {
      // biome-ignore lint/style/noNonNullAssertion: evaluated at Strapi build time without secrets
      encryptionKey: env('ENCRYPTION_KEY')!,
    },
    preview: {
      enabled: true,
      config: {
        allowedOrigins: [clientUrl],
        handler: async (uid, { documentId, status }) => {
          if (!PREVIEWABLE_UIDS.includes(uid)) return null;
          // Drafts resolve their slug from the draft version, so a renamed
          // entry still previews. The site renders the draft server-side
          // (src/pages/preview.astro): `status` picks draft vs published,
          // `secret` authenticates the request. Without a secret configured
          // there is nothing to authenticate against, so preview stays off.
          if (!previewSecret) return null;
          let pathname: string | null;
          if (uid === 'api::home.home' || uid === 'api::contact.contact') {
            pathname = contentPathname(uid, null);
          } else if (uid === 'api::global.global') {
            pathname = '/';
          } else {
            type Uid = Parameters<Core.Strapi['documents']>[0];
            const document = await strapi
              .documents(uid as Uid)
              .findOne({ documentId, status: status === 'published' ? 'published' : 'draft' });
            pathname = contentPathname(uid, docSlug(document));
          }
          if (!pathname) return null;
          const params = new URLSearchParams({
            url: pathname,
            secret: previewSecret,
            status: status === 'published' ? 'published' : 'draft',
          });
          return `${clientUrl}/preview?${params.toString()}`;
        },
      },
    },
    flags: {
      nps: env.bool('FLAG_NPS', true),
      promoteEE: env.bool('FLAG_PROMOTE_EE', true),
      docLinks: env.bool('FLAG_DOC_LINKS', true),
    },
  };
};

export default config;
