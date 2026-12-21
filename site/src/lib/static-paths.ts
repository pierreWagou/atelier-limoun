import type { Locale } from './i18n';
import { getPages, getServices } from './strapi';

// Slugs served by dedicated routes must never come from the CMS:
// /contact is driven by the contact single type, /galerie by the gallery
// collection, and /accueil is a legacy alias for /. Services win over
// pages on collision (nav and cards link `/{slug}` to the service).
const RESERVED: Record<Locale, Set<string>> = {
  fr: new Set(['contact', 'accueil', 'galerie']),
  en: new Set(['contact', 'accueil', 'galerie', 'gallery']),
};

export async function slugPaths(locale: Locale) {
  const opts = { locale };
  const [pages, services] = await Promise.all([
    getPages(opts).catch(() => []),
    getServices(opts).catch(() => []),
  ]);
  const reserved = RESERVED[locale];
  const seen = new Set<string>();
  const paths: { params: { slug: string } }[] = [];
  for (const service of services) {
    if (!service.slug || reserved.has(service.slug) || seen.has(service.slug)) continue;
    seen.add(service.slug);
    paths.push({ params: { slug: service.slug } });
  }
  for (const page of pages) {
    if (!page.slug || reserved.has(page.slug) || seen.has(page.slug)) continue;
    seen.add(page.slug);
    paths.push({ params: { slug: page.slug } });
  }
  return paths;
}
