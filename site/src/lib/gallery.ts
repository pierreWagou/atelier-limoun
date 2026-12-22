import { mediaUrl, type StrapiEntity, type StrapiImage, srcSetFor } from './strapi';

export interface Painting {
  src: string;
  /** Strapi medium format for thumbnail contexts (carousel cards). */
  thumbSrc?: string;
  /** Responsive srcset across Strapi formats, when the image carries several. */
  srcset?: string;
  alt: string;
  title: string;
  description?: string | null;
  /** Painting date as entered (MM/YY), shown on the cartel. */
  date?: string;
  /** Realisation kind (live = painted on the day, atelier = studio work); drives the cartel icon. */
  type?: 'live' | 'atelier';
  /** Linked to a wedding; the wall camera anchors its spawn view on these. */
  wedding?: boolean;
  /** Linked wedding's date (MM/YY as entered); drives recency ordering. */
  weddingDate?: string;
  width?: number;
  height?: number;
}

export interface Room {
  title?: string | null;
  description?: string | null;
  paintings: Painting[];
}

// --- Camera flight math (MuseumWall) -------------------------------------
// Flights interpolate in camera space — the world point under the viewport
// centre plus log-scale — so the wall glides in a straight world-space line
// toward its target while zooming exponentially, instead of translate and
// scale drifting against each other.

interface CameraState {
  scale: number;
  tx: number;
  ty: number;
}

/** World point currently under the viewport centre. */
export function cameraCenter(
  state: CameraState,
  vw: number,
  vh: number,
): { cx: number; cy: number } {
  return { cx: (vw / 2 - state.tx) / state.scale, cy: (vh / 2 - state.ty) / state.scale };
}

/** Flight length from zoom travel + centre distance, symmetric in/out. */
export function flightDuration(from: CameraState, to: CameraState, vw: number, vh: number): number {
  const a = cameraCenter(from, vw, vh);
  const b = cameraCenter(to, vw, vh);
  const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
  const doublings = Math.abs(Math.log2(to.scale / from.scale));
  return Math.min(1100, Math.max(450, Math.round(420 + 260 * doublings + 0.15 * dist)));
}

// Minimal file shape shared by CMS images and folder-listing files.
interface FileLike {
  url?: string | null;
  name?: string | null;
  alternativeText?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
  formats?: StrapiImage['formats'];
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
  image: StrapiImage | FileLike | null | undefined,
  fallbackTitle?: string | null,
): Painting | null {
  const src = mediaUrl(image);
  if (!src) return null;
  const fileName = image?.url?.split('/').pop() ?? image?.name;
  const title =
    image?.alternativeText?.trim() || prettyName(fileName) || fallbackTitle || 'Sans titre';
  const thumbSrc = mediaUrl(image?.formats?.medium) ?? mediaUrl(image?.formats?.small);
  const srcset = srcSetFor(image);
  return {
    src,
    ...(thumbSrc ? { thumbSrc } : {}),
    ...(srcset ? { srcset } : {}),
    alt: image?.alternativeText?.trim() || title,
    title,
    description: image?.caption?.trim() || null,
    width: image?.width ?? undefined,
    height: image?.height ?? undefined,
  };
}

// One room per gallery entry: cover first, then the gallery photos.
// Entries without any photo are skipped (no placeholder frames).
export function roomsFromGalleries(galleries: StrapiEntity[]): Room[] {
  return galleries.flatMap((galleryEntry) => {
    const paintings = [galleryEntry.coverImage, ...(galleryEntry.gallery ?? [])]
      .map((image) => paintingFromImage(image, galleryEntry.title))
      .filter((painting): painting is Painting => painting !== null);
    if (paintings.length === 0) return [];
    return [{ title: galleryEntry.title, description: galleryEntry.description, paintings }];
  });
}

// Paintings from Painting entries: the entry title/description/date win
// over the image's own alt text/caption, and the linked wedding supplies
// fallbacks (its date when the painting has none, its place appended to
// the subtitle). Entries without an image skip.
export function paintingsFromPaintings(
  entries: Array<{
    title?: string | null;
    type?: string | null;
    description?: string | null;
    date?: string | null;
    image?: FileLike | null;
    wedding?: { date?: string | null; place?: string | null } | null;
  }>,
): Painting[] {
  return entries.flatMap((entry) => {
    const base = paintingFromImage(entry.image ?? null, entry.title?.trim() || undefined);
    if (!base) return [];
    const entryTitle = entry.title?.trim() || undefined;
    const entryDate = entry.date?.trim() || entry.wedding?.date?.trim() || undefined;
    const entryType = entry.type === 'live' || entry.type === 'atelier' ? entry.type : undefined;
    const subtitle = entry.description?.trim() || base.description || undefined;
    const place = entry.wedding?.place?.trim() || undefined;
    const description = [subtitle, place].filter(Boolean).join(' ● ') || null;
    return [
      {
        ...base,
        title: entryTitle ?? base.title,
        alt: entryTitle ?? base.alt,
        description,
        ...(entryDate ? { date: entryDate } : {}),
        ...(entryType ? { type: entryType } : {}),
        ...(entry.wedding ? { wedding: true } : {}),
        ...(entry.wedding?.date?.trim() ? { weddingDate: entry.wedding.date.trim() } : {}),
      },
    ];
  });
}

// Wedding recency for ordering the centred block: CMS wedding dates
// arrive as MM/YY (occasionally ISO); anything else counts as oldest.
function weddingTime(painting: Painting): number {
  const value = painting.weddingDate?.trim();
  if (!value) return -Infinity;
  const iso = /^(\d{4})-(\d{2})/.exec(value);
  if (iso) return Number(iso[1]) * 12 + Number(iso[2]);
  const yearOnly = /^(\d{4})$/.exec(value);
  if (yearOnly) return Number(yearOnly[1]) * 12;
  const monthYear = /^(\d{2})\/(\d{2})$/.exec(value);
  if (monthYear) return (2000 + Number(monthYear[2])) * 12 + Number(monthYear[1]);
  return -Infinity;
}

// /galerie wall: one flattened hang. A Painting entry whose image already
// hangs in a gallery entry (same src) merges onto that copy (entry
// title/description and wedding flags win) instead of duplicating it.
// Wedding-linked paintings form the centred block, most recent at the
// exact centre with the rest alternating right/left by recency;
// unlinked paintings split evenly around the block. Input order is
// otherwise preserved — CMS order carries no meaning here.
export function galleryWallRooms(galleries: StrapiEntity[], paintings: Painting[] = []): Room[] {
  const galleryPaintings = roomsFromGalleries(galleries).flatMap((room) => room.paintings);
  const bySrc = new Map(galleryPaintings.map((painting) => [painting.src, painting]));
  const seen = new Set<string>();
  const fresh: Painting[] = [];
  for (const painting of paintings) {
    const existing = bySrc.get(painting.src);
    if (existing) {
      existing.title = painting.title;
      existing.alt = painting.alt;
      if (painting.description) existing.description = painting.description;
      if (painting.date && !existing.date) existing.date = painting.date;
      if (painting.type && !existing.type) existing.type = painting.type;
      if (painting.wedding) existing.wedding = true;
      if (painting.weddingDate && !existing.weddingDate)
        existing.weddingDate = painting.weddingDate;
    } else if (!seen.has(painting.src)) {
      seen.add(painting.src);
      fresh.push(painting);
    }
  }
  const all = [...galleryPaintings, ...fresh];
  if (all.length === 0) return [];
  const linked = all
    .filter((painting) => painting.wedding)
    .sort((a, b) => weddingTime(b) - weddingTime(a) || a.title.localeCompare(b.title));
  if (linked.length === 0) return [{ paintings: all }];
  const unlinked = all.filter((painting) => !painting.wedding);
  const [mostRecent, ...rest] = linked;
  const right: Painting[] = [];
  const left: Painting[] = [];
  rest.forEach((painting, index) => {
    if (index % 2 === 0) right.push(painting);
    else left.push(painting);
  });
  const block = [...left.reverse(), mostRecent, ...right];
  const unlinkedBefore = unlinked.slice(0, Math.floor(unlinked.length / 2));
  return [
    {
      paintings: [...unlinkedBefore, ...block, ...unlinked.slice(unlinkedBefore.length)],
    },
  ];
}

// Canonical stationery piece order within a wedding.
const STATIONERY_TYPE_ORDER = [
  'faire-part',
  'invitation',
  'illustration',
  'nom',
  'menu',
  'plan-de-table',
  'remerciement',
  'autre',
] as const;

const STATIONERY_TYPE_LABELS: Record<string, string> = {
  'plan-de-table': 'Plan de table',
};

function stationeryTypeLabel(type?: string | null): string {
  const value = type?.trim();
  if (!value) return 'Papeterie';
  return STATIONERY_TYPE_LABELS[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
}

// Papeterie pieces as flat carousel paintings: grouped by wedding (order of
// first appearance), canonical type order within a wedding, wedding-less
// pieces last. Card title is the piece title override or the type label;
// the subtitle carries the wedding (title — date · place).
export function paintingsFromStationeries(
  entries: Array<{
    title?: string | null;
    type?: string | null;
    image?: FileLike | null;
    wedding?: {
      documentId?: string;
      title?: string | null;
      date?: string | null;
      place?: string | null;
    } | null;
  }>,
): Painting[] {
  const weddingRank = new Map<string, number>();
  for (const entry of entries) {
    const id = entry.wedding?.documentId;
    if (id && !weddingRank.has(id)) weddingRank.set(id, weddingRank.size);
  }
  const typeRank = (type?: string | null) => {
    const rank = (STATIONERY_TYPE_ORDER as readonly string[]).indexOf(type?.trim() ?? '');
    return rank === -1 ? STATIONERY_TYPE_ORDER.length : rank;
  };
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const wa = a.entry.wedding?.documentId
        ? (weddingRank.get(a.entry.wedding.documentId) ?? 0)
        : Number.MAX_SAFE_INTEGER;
      const wb = b.entry.wedding?.documentId
        ? (weddingRank.get(b.entry.wedding.documentId) ?? 0)
        : Number.MAX_SAFE_INTEGER;
      return wa - wb || typeRank(a.entry.type) - typeRank(b.entry.type) || a.index - b.index;
    })
    .flatMap(({ entry }) => {
      const typeLabel = stationeryTypeLabel(entry.type);
      const base = paintingFromImage(entry.image ?? null, entry.title?.trim() || typeLabel);
      if (!base) return [];
      const wedding = entry.wedding;
      const weddingLine = wedding
        ? [
            wedding.title?.trim(),
            [wedding.date?.trim(), wedding.place?.trim()].filter(Boolean).join(' · '),
          ]
            .filter(Boolean)
            .join(' ● ')
        : '';
      return [
        {
          ...base,
          title: entry.title?.trim() || typeLabel,
          description: weddingLine || base.description || undefined,
        },
      ];
    });
}

// Paintings straight from a media-library folder listing (cover-less by
// nature): same title/caption rules as the museum wall.
export function paintingsFromFiles(
  files: Array<FileLike | null | undefined>,
  fallbackTitle?: string | null,
): Painting[] {
  return files
    .map((file) => paintingFromImage(file, fallbackTitle))
    .filter((painting): painting is Painting => painting !== null);
}
