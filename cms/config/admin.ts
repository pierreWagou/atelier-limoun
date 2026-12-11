import type { Core } from '@strapi/strapi';
import { contentPathname, docSlug } from '../src/api/shared/frontend-urls';

const PREVIEWABLE_UIDS = [
  'api::page.page',
  'api::galerie.galerie',
  'api::prestation.prestation',
  'api::home.home',
  'api::contact.contact',
  'api::global.global',
];

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Admin => {
  const clientUrl = env('CLIENT_URL', 'http://localhost:4321');
  // Fail fast with a named variable instead of a non-null assertion: a
  // missing secret should break the boot log, not a request handler.
  const required = (name: string): string => {
    const value = env(name);
    if (!value) throw new Error(`Missing required env var ${name}`);
    return value;
  };

  return {
    auth: {
      secret: required('ADMIN_JWT_SECRET'),
    },
    apiToken: {
      salt: required('API_TOKEN_SALT'),
    },
    transfer: {
      token: {
        salt: required('TRANSFER_TOKEN_SALT'),
      },
    },
    secrets: {
      encryptionKey: required('ENCRYPTION_KEY'),
    },
    preview: {
      enabled: true,
      config: {
        allowedOrigins: [clientUrl],
        handler: async (uid, { documentId, status }) => {
          if (!PREVIEWABLE_UIDS.includes(uid)) return null;
          // Built-in preview only: point at the site URL. Drafts resolve
          // their slug from the draft version; a draft with unpublished
          // changes still opens the published page (a static site has
          // nothing else to render drafts against).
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
          return pathname ? `${clientUrl}${pathname}` : null;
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
