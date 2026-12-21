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

export interface CameraState {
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
    const description = [subtitle, place].filter(Boolean).join(' — ') || null;
    return [
      {
        ...base,
        title: entryTitle ?? base.title,
        alt: entryTitle ?? base.alt,
        description,
        ...(entryDate ? { date: entryDate } : {}),
        ...(entryType ? { type: entryType } : {}),
        ...(entry.wedding ? { wedding: true } : {}),
      },
    ];
  });
}

// /galerie wall: Gallery-entry rooms first, then the Painting room. A
// painting whose image already hangs in an entry room (same src) is
// skipped, so a picture placed in both appears once, in the entry room.
export function galleryWallRooms(galleries: StrapiEntity[], paintings: Painting[] = []): Room[] {
  const rooms = roomsFromGalleries(galleries);
  const seen = new Set(rooms.flatMap((room) => room.paintings.map((painting) => painting.src)));
  const fresh = (list: Painting[]) =>
    list.filter((painting) => {
      if (seen.has(painting.src)) return false;
      seen.add(painting.src);
      return true;
    });
  // Centre the wedding-linked paintings in the room: unlinked ones split
  // evenly around the linked block (relative order preserved within each).
  const linkedPaintings = paintings.filter((painting) => painting.wedding);
  const unlinkedPaintings = paintings.filter((painting) => !painting.wedding);
  const unlinkedBefore = unlinkedPaintings.slice(0, Math.floor(unlinkedPaintings.length / 2));
  const orderedPaintings = [
    ...unlinkedBefore,
    ...linkedPaintings,
    ...unlinkedPaintings.slice(unlinkedBefore.length),
  ];
  const paintingHang = fresh(orderedPaintings);
  if (paintingHang.length > 0) rooms.push({ title: 'Peintures', paintings: paintingHang });
  return rooms;
}

// Canonical stationery piece order within a wedding.
export const STATIONERY_TYPE_ORDER = [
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
            .join(' — ')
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
