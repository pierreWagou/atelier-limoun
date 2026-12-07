import type { Core } from '@strapi/strapi';

const PREVIEWABLE_UIDS = ['api::page.page', 'api::galerie.galerie', 'api::prestation.prestation'];

function docSlug(document: unknown): string | null {
  if (typeof document !== 'object' || document === null) return null;
  const slug = (document as Record<string, unknown>).slug;
  return typeof slug === 'string' && slug.length > 0 ? slug : null;
}

function previewPathname(uid: string, slug: string | null): string | null {
  switch (uid) {
    case 'api::home.home':
      return '/';
    case 'api::contact.contact':
      return '/contact';
    case 'api::page.page':
      return slug ? `/${slug}` : null;
    case 'api::galerie.galerie':
      return slug ? `/galerie/${slug}` : null;
    case 'api::prestation.prestation':
      return slug ? `/${slug}` : null;
    default:
      return null;
  }
}

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Admin => {
  const clientUrl = env('CLIENT_URL', 'http://localhost:4321');

  return {
    auth: {
      secret: env('ADMIN_JWT_SECRET')!,
    },
    apiToken: {
      salt: env('API_TOKEN_SALT')!,
    },
    transfer: {
      token: {
        salt: env('TRANSFER_TOKEN_SALT')!,
      },
    },
    secrets: {
      encryptionKey: env('ENCRYPTION_KEY')!,
    },
    preview: {
      enabled: true,
      config: {
        allowedOrigins: [clientUrl],
        handler: async (uid, { documentId, status }) => {
          // Drafts have no public page yet (the static site bakes published
          // content): preview unlocks once the entry is published.
          if (PREVIEWABLE_UIDS.includes(uid) && status !== 'published') return null;
          if (uid === 'api::home.home' || uid === 'api::contact.contact') {
            return `${clientUrl}${previewPathname(uid, null)}`;
          }
          if (
            uid === 'api::page.page' ||
            uid === 'api::galerie.galerie' ||
            uid === 'api::prestation.prestation'
          ) {
            const document = await strapi.documents(uid).findOne({ documentId });
            const pathname = previewPathname(uid, docSlug(document));
            return pathname ? `${clientUrl}${pathname}` : null;
          }
          return null;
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
