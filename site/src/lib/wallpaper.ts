import { getUploadFile, STRAPI_URL, type StrapiFetchOpts } from './strapi';

export interface TileSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
}

// Staggered quincunx, lemon 130px in a 640×560 cell: two offset pairs
// with even gutters so the motif reads as one continuous surface —
// never as a dense band over an empty one.
const TILE_W = 640;
const TILE_H = 560;
const SPOTS: TileSpot[] = [
  { x: 40, y: 50, w: 130, h: 154, rotate: -6 },
  { x: 370, y: 50, w: 130, h: 154, rotate: 5 },
  { x: 200, y: 315, w: 130, h: 154, rotate: 4 },
  { x: 490, y: 315, w: 130, h: 154, rotate: -4 },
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

// Fetch the citron-noir asset, embed it into the staggered tile. Null when
// the CMS has no such file (or is unreachable): the wall stays plain cream.
export async function getCitronWallpaper(opts?: StrapiFetchOpts): Promise<string | null> {
  const file = await getUploadFile('citron-noir', opts).catch(() => undefined);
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
