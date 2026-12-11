import { mediaUrl, type StrapiEntity, type StrapiImage } from './strapi';

export interface Painting {
  src: string;
  alt: string;
  title: string;
  description?: string | null;
  width?: number;
  height?: number;
}

export interface Room {
  title?: string | null;
  description?: string | null;
  paintings: Painting[];
}

// Media library filenames carry Strapi's hash suffix
// ("Toile_Thommy_Julie_d68e3a40b3_feae981160.png"): strip the extension,
// drop trailing hex chunks, humanize the rest — a readable fallback until
// the owner sets the media title (alternativeText) in the CMS.
function prettyName(name?: string | null): string | undefined {
  if (!name) return undefined;
  const base = name.replace(/\.[a-z0-9]+$/i, '');
  const parts = base.split(/[_-]+/).filter(Boolean);
  const words = parts.filter((part) => !/^[0-9a-f]{6,}$/i.test(part));
  if (words.length === 0) return undefined;
  const titled = words.join(' ').replace(/\s+/g, ' ').trim();
  return titled ? titled.charAt(0).toUpperCase() + titled.slice(1) : undefined;
}

function paintingFromImage(
  image: StrapiImage | null | undefined,
  fallbackTitle?: string | null,
): Painting | null {
  const src = mediaUrl(image);
  if (!src) return null;
  const fileName = image?.url?.split('/').pop() ?? image?.name;
  const title =
    image?.alternativeText?.trim() || prettyName(fileName) || fallbackTitle || 'Sans titre';
  return {
    src,
    alt: image?.alternativeText?.trim() || title,
    title,
    description: image?.caption?.trim() || null,
    width: image?.width,
    height: image?.height,
  };
}

// One room per galerie entry: cover first, then the gallery photos.
// Entries without any photo are skipped (no placeholder frames).
export function roomsFromGaleries(galeries: StrapiEntity[]): Room[] {
  return galeries.flatMap((galerie) => {
    const paintings = [galerie.coverImage, ...(galerie.gallery ?? [])]
      .map((image) => paintingFromImage(image, galerie.title))
      .filter((painting): painting is Painting => painting !== null);
    if (paintings.length === 0) return [];
    return [{ title: galerie.title, description: galerie.description, paintings }];
  });
}
