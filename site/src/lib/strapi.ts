export const STRAPI_URL = import.meta.env.STRAPI_URL ?? 'http://localhost:1337';
const STRAPI_TOKEN = import.meta.env.STRAPI_TOKEN;

export interface StrapiImage {
  url: string;
  alternativeText?: string;
}

export interface StrapiResponse<T> {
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
  stepsTitle?: string;
  formulesTitle?: string;
  detailsTitle?: string;
  testimonialsTitle?: string;
  pricePrefix?: string;
  includesLabel?: string;
  heroBaseline?: string;
  heroTitle?: string;
  prestationsTitle?: string;
  storiesTitle?: string;
  storiesLinkLabel?: string;
  kicker?: string;
}

async function strapiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${STRAPI_URL}/api${path}`, {
    headers: STRAPI_TOKEN ? { Authorization: `Bearer ${STRAPI_TOKEN}` } : {},
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `Strapi ${path} failed: ${res.status} ${res.statusText} — ${body.slice(0, 200)}`,
    );
  }
  return res.json() as Promise<T>;
}

export function mediaUrl(image?: StrapiImage | null): string | undefined {
  if (!image?.url) return undefined;
  return image.url.startsWith('http') ? image.url : `${STRAPI_URL}${image.url}`;
}

export async function getGlobal() {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity>>(
    '/global?populate=socialLinks&populate=logo',
  );
  return data;
}

export async function getHome() {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity>>('/home?populate=heroImage');
  return data;
}

export async function getGaleries() {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    '/galeries?sort=order:asc&populate=coverImage',
  );
  return data;
}

export async function getGalerie(slug: string) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    `/galeries?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=coverImage&populate=gallery`,
  );
  return data[0];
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
}

export interface StrapiDetail {
  title?: string;
  text?: string;
  image?: StrapiImage | null;
}

export interface StrapiPrestation {
  documentId: string;
  title?: string;
  slug?: string;
  navLabel?: string;
  intro?: string;
  excerpt?: string;
  kicker?: string;
  heroImage?: StrapiImage | null;
  steps?: StrapiStep[];
  formules?: StrapiFormule[];
  testimonials?: StrapiTestimonial[];
  details?: StrapiDetail[];
}

export interface StrapiContactField {
  label?: string;
  name?: string;
  kind?: 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'checkboxes';
  required?: boolean;
  placeholder?: string;
  options?: string;
}

export interface StrapiContact {
  title?: string;
  intro?: string;
  fields?: StrapiContactField[];
  submitLabel?: string;
  successMessage?: string;
}

export async function getPrestations() {
  const { data } = await strapiFetch<StrapiResponse<StrapiPrestation[]>>(
    '/prestations?fields=title,slug,navLabel,intro,excerpt,kicker&populate=heroImage&populate=testimonials',
  );
  return data;
}

export async function getPrestation(slug: string) {
  const { data } = await strapiFetch<StrapiResponse<StrapiPrestation[]>>(
    `/prestations?filters[slug][$eq]=${encodeURIComponent(slug)}&populate[heroImage]=true&populate[steps]=*&populate[formules][populate]=*&populate[testimonials][populate]=*&populate[details][populate]=*`,
  );
  return data[0] ?? null;
}

export async function getPages() {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>('/pages?fields=title,slug');
  return data;
}

export async function getContact() {
  const { data } = await strapiFetch<StrapiResponse<StrapiContact>>('/contact?populate=fields');
  return data;
}

export async function getPage(slug: string) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    `/pages?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=heroImage`,
  );
  return data[0];
}
