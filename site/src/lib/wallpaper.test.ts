import { describe, expect, it } from 'vitest';
import { buildWallpaperTile } from './wallpaper';

describe('buildWallpaperTile', () => {
  it('embeds the lemon raster into a staggered self-contained tile', () => {
    const tile = buildWallpaperTile('data:image/png;base64,AAA', [
      { x: 60, y: 44, w: 130, h: 154, rotate: -6 },
      { x: 225, y: 330, w: 130, h: 154 },
    ]);
    expect(tile.startsWith('url("data:image/svg+xml,')).toBe(true);
    const svg = decodeURIComponent(tile.slice('url("data:image/svg+xml,'.length, -2));
    expect(svg).toContain('width="640" height="560"');
    expect(svg.match(/<image /g)).toHaveLength(2);
    expect(svg).toContain('href="data:image/png;base64,AAA"');
    expect(svg).toContain('rotate(-6');
    expect(svg.match(/<image [^>]*href="http/) ?? []).toHaveLength(0);
  });

  it('ships a balanced four-lemon quincunx by default', () => {
    const tile = buildWallpaperTile('data:image/png;base64,AAA');
    const svg = decodeURIComponent(tile.slice('url("data:image/svg+xml,'.length, -2));
    expect(svg.match(/<image /g)).toHaveLength(4);
  });
});
