const STRAPI_URL = import.meta.env.STRAPI_URL ?? 'http://localhost:1337';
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
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity>>('/home');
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
}

export interface StrapiTestimonial {
  quote?: string;
  author?: string;
}

export interface StrapiPrestation {
  documentId: string;
  title?: string;
  slug?: string;
  intro?: string;
  excerpt?: string;
  heroImage?: StrapiImage | null;
  steps?: StrapiStep[];
  formules?: StrapiFormule[];
  testimonials?: StrapiTestimonial[];
  practicalDetails?: string;
}

export async function getPrestations() {
  const { data } = await strapiFetch<StrapiResponse<StrapiPrestation[]>>(
    '/prestations?fields=title,slug,intro,excerpt&populate=heroImage',
  );
  return data;
}

export async function getPrestation(slug: string) {
  const { data } = await strapiFetch<StrapiResponse<StrapiPrestation[]>>(
    `/prestations?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=heroImage&populate=steps&populate=formules&populate=testimonials`,
  );
  return data[0] ?? null;
}

export async function getPages() {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>('/pages?fields=slug');
  return data;
}

export async function getPage(slug: string) {
  const { data } = await strapiFetch<StrapiResponse<StrapiEntity[]>>(
    `/pages?filters[slug][$eq]=${encodeURIComponent(slug)}&populate=heroImage`,
  );
  return data[0];
}
