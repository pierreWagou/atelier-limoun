export const STRAPI_URL = import.meta.env.STRAPI_URL ?? 'http://localhost:1337';
const STRAPI_TOKEN = import.meta.env.STRAPI_TOKEN;

type StrapiStatus = 'draft' | 'published';

export interface StrapiFetchOpts {
  status?: StrapiStatus;
  token?: string;
  // Site locale ('fr' | 'en'); the French default locale is requested
  // implicitly (no param) so default-locale URLs stay unchanged.
  locale?: string;
}

export interface StrapiImage {
  url: string;
  alternativeText?: string;
  caption?: string | null;
  name?: string;
  width?: number;
  height?: number;
  /** Strapi-generated resizes (thumbnail/small/medium/large), when present. */
  formats?: Record<string, { url: string; width?: number; height?: number } | undefined>;
}

interface StrapiResponse<T> {
  data: T;
}

export interface StrapiEntity {
  documentId: string;
  title?: string;
  subtitle?: string;
  slug?: string;
  content?: string;
  description?: string;
  intro?: string;
  order?: number;
  siteName?: string;
  tagline?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  footerText?: string;
  logo?: StrapiImage | null;
  heroImage?: StrapiImage | null;
  coverImage?: StrapiImage | null;
  gallery?: StrapiImage[];
  socialLinks?: { network: string; url: string }[];
  galleryTitle?: string;
  ctaTitle?: string;
  ctaSubtitle?: string;
  ctaButtonLabel?: string;
  moreLabel?: string;
  testimonialsTitle?: string;
  heroBaseline?: string;
  heroTitle?: string;
  servicesTitle?: string;
  storiesTitle?: string;
  storiesLinkLabel?: string;
  kicker?: string;
  navLabel?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoImage?: StrapiImage | null;
  seoNoIndex?: boolean;
  defaultSeoImage?: StrapiImage | null;
  gallerySeoTitle?: string;
  gallerySeoDescription?: string;
}

async function strapiFetch<T>(path: string, opts?: StrapiFetchOpts): Promise<T> {
  const append = (url: string, key: string, value: string) =>
    `${url}${url.includes('?') ? '&' : '?'}${key}=${value}`;
  let withStatus = path;
  if (opts?.locale && opts.locale !== 'fr' && opts.locale !== 'fr-FR') {
    withStatus = append(withStatus, 'locale', encodeURIComponent(opts.locale));
  }
  if (opts?.status != null) withStatus = append(withStatus, 'status', opts.status);
  const token = opts?.token ?? STRAPI_TOKEN;
  const res = await fetch(`${STRAPI_URL}/api${withStatus}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `Strapi ${path} failed: ${res.status} ${res.statusText} — ${body.slice(0, 200)}`,
    );
  }
  return res.json() as Promise<T>;
}

export function mediaUrl(
  image?: { url?: string | null; formats?: StrapiImage['formats'] } | null,
  format?: string,
): string | undefined {
  const candidate = format ? image?.formats?.[format]?.url : image?.url;
  const url = candidate ?? image?.url;
  if (!url) return undefined;
  return url.startsWith('http') ? url : `${STRAPI_URL}${url}`;
}

/** Responsive `srcset` from Strapi's generated formats plus the original. */
export function srcSetFor(
  image?: {
    url?: string | null;
    width?: number | null;
    formats?: StrapiImage['formats'];
  } | null,
): string | undefined {
  if (!image?.url) return undefined;
  const byWidth = new Map<number, string>();
  for (const format of Object.values(image.formats ?? {})) {
    const url = format?.url ? mediaUrl({ url: format.url }) : undefined;
    if (url && format?.width) byWidth.set(format.width, url);
  }
  const original = mediaUrl(image);
  if (image.width && original) byWidth.set(image.width, original);
  if (byWidth.size < 2) return undefined;
  return [...byWidth.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([width, url]) => `${url} ${width}w`)
    .join(', ');
}

/** Alt text: the CMS alternativeText when non-blank, else the fallback. */
export function mediaAlt(
  image: { alternativeText?: string | null } | null | undefined,
  fallback: string,
): string {
  return image?.alternativeText?.trim() || fallback;
}

// Public media metadata (granted in CMS bootstrap): resolve a wallpaper or
// motif by file name. Newest upload wins when several share the name.
interface StrapiUploadFile {
  url: string;
  name?: string;
  width?: number;
  height?: number;
}

export async function getUploadFile(name: string, opts?: StrapiFetchOpts) {
  const { locale: _locale, ...sharedOpts } = opts ?? {};
  const files = await strapiFetch<StrapiUploadFile[]>(
    `/upload/files?filters[name][$containsi]=${encodeURIComponent(name)}&fields=name,url,width,height&sort=createdAt:desc`,
    sharedOpts,
  );
  return files[0];
}

// Book covers by asset name: the owner hangs exactly two files named
// `front` and `back` (any folder). Exact case-insensitive match —
// newest upload wins when several share the name. Nulls when missing
// so callers fall back to the designed covers.
export async function getCoverImages(opts?: StrapiFetchOpts) {
  const { locale: _locale, ...sharedOpts } = opts ?? {};
  const files = await strapiFetch<FolderFile[]>(
    '/upload/files?filters[name][$in][0]=front&filters[name][$in][1]=back&fields=name,url,width,height,alternativeText&sort=createdAt:desc',
    sharedOpts,
  ).catch(() => []);
  const byName = (n: string) => files.find((f) => f.name?.toLowerCase() === n) ?? null;
  return { front: byName('front'), back: byName('back') };
}

export interface FolderFile {
  url: string;
  name?: string;
  alternativeText?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
  formats?: StrapiImage['formats'];
}

// Public read-only folder listing (granted in CMS bootstrap): every image
// in a media-library folder, oldest upload first. Empty when the folder
// is missing so pages keep rendering off their gallery entries instead.
export async function getFolderFiles(folder: string, opts?: StrapiFetchOpts) {
  const { locale: _locale, ...sharedOpts } = opts ?? {};
  const { data } = await strapiFetch<{ data: FolderFile[] }>(
    `/folder-media?folder=${encodeURIComponent(folder)}`,
    sharedOpts,
  );
  return data ?? [];
}

export async function getGlobal(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity>>(
    '/global?populate=socialLinks&populate=logo&populate=defaultSeoImage',
    opts,
  );
  return data;
}

export async function getHome(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity>>(
    '/home?populate=heroImage&populate=seoImage',
    opts,
  );
  return data;
}

export interface StrapiServiceSettings {
  stepsTitle?: string;
  formulesTitle?: string;
  detailsTitle?: string;
  pricePrefix?: string;
  includesLabel?: string;
}

export async function getServiceSettings(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiServiceSettings>>(
    '/service-setting',
    opts,
  );
  return data;
}

export async function getGalleries(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    '/galleries?sort=order:asc&populate=coverImage&populate=gallery',
    opts,
  );
  return data;
}

export interface StrapiStep {
  title?: string;
  text?: string;
}

export interface StrapiFormule {
  name?: string;
  description?: string;
  price?: string;
  kicker?: string;
  image?: StrapiImage | null;
}

export interface StrapiTestimonial {
  quote?: string;
  author?: string;
  image?: StrapiImage | null;
  order?: number;
}

export interface StrapiDetail {
  title?: string;
  text?: string;
  image?: StrapiImage | null;
}

export interface StrapiService {
  documentId: string;
  title?: string;
  slug?: string;
  navLabel?: string;
  cardTitle?: string;
  order?: number;
  intro?: string;
  excerpt?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoImage?: StrapiImage | null;
  seoNoIndex?: boolean;
  kicker?: string;
  heroImage?: StrapiImage | null;
  folder?: string;
  showInGallery?: boolean;
  steps?: StrapiStep[];
  formules?: StrapiFormule[];
  details?: StrapiDetail[];
}

export async function getTestimonials(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiTestimonial[]>>(
    '/testimonials?sort=order:asc&populate=image',
    opts,
  );
  return data;
}

export interface StrapiContactField {
  label?: string;
  name?: string;
  kind?: 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'checkboxes';
  required?: boolean;
  placeholder?: string;
  options?: string;
}

interface StrapiContact {
  title?: string;
  fields?: StrapiContactField[];
  submitLabel?: string;
  successMessage?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoImage?: StrapiImage | null;
  seoNoIndex?: boolean;
}

export async function getServices(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiService[]>>(
    '/services?fields=title,slug,navLabel,cardTitle,intro,excerpt,kicker,order,folder,showInGallery&sort=order:asc&populate=heroImage',
    opts,
  );
  return data;
}

export interface StrapiWedding {
  documentId?: string;
  title?: string;
  date?: string;
  place?: string;
}

export interface StrapiPainting {
  title?: string;
  type?: string;
  description?: string;
  date?: string;
  image?: StrapiImage | null;
  wedding?: StrapiWedding | null;
}

export async function getPaintings(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiPainting[]>>(
    '/paintings?populate[image]=true&populate[wedding]=true&sort=createdAt:asc',
    opts,
  );
  return data;
}

export interface StrapiWedding {
  documentId?: string;
  title?: string;
  date?: string;
  place?: string;
}

export interface StrapiStationery {
  title?: string;
  type?: string;
  image?: StrapiImage | null;
  wedding?: StrapiWedding | null;
}

export async function getStationeries(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiStationery[]>>(
    '/stationeries?populate[wedding]=true&populate[image]=true&sort=createdAt:asc',
    opts,
  );
  return data;
}

export async function getService(slug: string, opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiService[]>>(
    `/services?filters[slug][$eq]=${encodeURIComponent(slug)}&populate[heroImage]=true&populate[seoImage]=true&populate[steps]=*&populate[formules][populate]=*&populate[details][populate]=*`,
    opts,
  );
  return data[0] ?? null;
}

export async function getPages(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    '/pages?fields=title,slug,navLabel',
    opts,
  );
  return data;
}

export async function getContact(opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiContact>>(
    '/contact?populate=fields&populate=seoImage',
    opts,
  );
  return data;
}

export async function getPage(slug: string, opts?: StrapiFetchOpts) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    `/pages?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=heroImage&populate=seoImage`,
    opts,
  );
  return data[0];
}
