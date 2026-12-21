import { getUploadFile, STRAPI_URL, type StrapiFetchOpts } from './strapi';

interface TileSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
}

// Staggered rows, lemon 60px in a 640×560 cell: nine motifs with generous
// gutters so the paper feels dressed but still airy. Tile dims are exported
// so Base.astro can mirror them to CSS vars (--wallpaper-tile-w/h) — the
// background-size in global.css must track this tile exactly.
export const TILE_W = 640;
export const TILE_H = 560;
const SPOTS: TileSpot[] = [
  { x: 30, y: 50, w: 60, h: 71, rotate: -5 },
  { x: 250, y: 50, w: 60, h: 71, rotate: 6 },
  { x: 470, y: 50, w: 60, h: 71, rotate: -4 },
  { x: 140, y: 220, w: 60, h: 71, rotate: 4 },
  { x: 360, y: 220, w: 60, h: 71, rotate: -6 },
  { x: 540, y: 220, w: 60, h: 71, rotate: 5 },
  { x: 30, y: 390, w: 60, h: 71, rotate: 5 },
  { x: 250, y: 390, w: 60, h: 71, rotate: -4 },
  { x: 470, y: 390, w: 60, h: 71, rotate: 6 },
];

// Compose a self-contained SVG tile: the raster lemon is base64-embedded
// (background SVGs cannot load external files), so the whole wallpaper is
// one data URI baked at build time — no runtime cost, no CORS.
export function buildWallpaperTile(pngDataUrl: string, spots = SPOTS): string {
  const images = spots
    .map((spot) => {
      const cx = spot.x + spot.w / 2;
      const cy = spot.y + spot.h / 2;
      const tilt = spot.rotate ? ` transform="rotate(${spot.rotate} ${cx} ${cy})"` : '';
      return `<image href="${pngDataUrl}" x="${spot.x}" y="${spot.y}" width="${spot.w}" height="${spot.h}"${tilt}/>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${TILE_H}">${images}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Fetch a citron asset by name, embed it into the staggered tile. Null
// when the CMS has no such file (or is unreachable): try the next name.
async function loadCitronTile(name: string, opts?: StrapiFetchOpts): Promise<string | null> {
  const file = await getUploadFile(name, opts).catch(() => undefined);
  if (!file?.url) return null;
  try {
    const res = await fetch(new URL(file.url, STRAPI_URL));
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer()).toString('base64');
    return buildWallpaperTile(`data:image/png;base64,${bytes}`);
  } catch {
    return null;
  }
}

// The yellow citron hangs the gallery; the black one is the fallback when
// the media library has no yellow upload. null keeps the wall plain cream.
export async function getCitronWallpaper(opts?: StrapiFetchOpts): Promise<string | null> {
  return (await loadCitronTile('citron-jaune', opts)) ?? loadCitronTile('citron-noir', opts);
}
