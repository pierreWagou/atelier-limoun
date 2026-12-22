// Single mapping from content to public URL, shared by the admin Preview
// config and the IndexNow submitter. One place to update for a new route.
export function contentPathname(uid: string, slug: string | null): string | null {
  switch (uid) {
    case 'api::global.global':
    case 'api::home.home':
      return '/';
    case 'api::contact.contact':
      return '/contact';
    case 'api::page.page':
      return slug ? `/${slug}` : null;
    case 'api::gallery.gallery':
      // Gallery entries hang on the single /galerie mosaic — no per-entry page.
      return '/galerie';
    case 'api::service.service':
      return slug ? `/${slug}` : null;
    default:
      return null;
  }
}

export function docSlug(document: unknown): string | null {
  if (typeof document !== 'object' || document === null) return null;
  const slug = (document as Record<string, unknown>).slug;
  return typeof slug === 'string' && slug.length > 0 ? slug : null;
}
