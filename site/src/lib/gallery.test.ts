import { describe, expect, it } from 'vitest';
import {
  flightDuration,
  galleryWallRooms,
  paintingsFromPaintings,
  paintingsFromStationeries,
  roomsFromGalleries,
} from './gallery';
import type { StrapiEntity } from './strapi';

function galleryEntry(overrides: Partial<StrapiEntity> = {}): StrapiEntity {
  return { documentId: 'doc', ...overrides };
}

describe('roomsFromGalleries', () => {
  it('hangs cover and gallery photos with CMS titles and cartels', () => {
    const rooms = roomsFromGalleries([
      galleryEntry({
        title: 'Galerie',
        description: 'La salle',
        coverImage: {
          url: '/uploads/cover.png',
          alternativeText: 'La Baigneuse',
          caption: 'Huile sur toile, 2024',
          width: 800,
          height: 600,
        },
        gallery: [{ url: '/uploads/deux.png', width: 600, height: 800 }],
      }),
    ]);
    expect(rooms).toHaveLength(1);
    expect(rooms[0]?.title).toBe('Galerie');
    expect(rooms[0]?.paintings).toHaveLength(2);
    expect(rooms[0]?.paintings[0]).toMatchObject({
      src: expect.stringContaining('/uploads/cover.png'),
      title: 'La Baigneuse',
      description: 'Huile sur toile, 2024',
    });
  });

  it('falls back to a humanized filename when the media has no title', () => {
    const rooms = roomsFromGalleries([
      galleryEntry({
        gallery: [{ url: '/uploads/Toile_Thommy_Julie_d68e3a40b3.png', width: 4, height: 3 }],
      }),
    ]);
    expect(rooms[0]?.paintings[0]?.title).toBe('Toile Thommy Julie');
  });

  it('derives thumbSrc from the medium format when present', () => {
    const rooms = roomsFromGalleries([
      galleryEntry({
        gallery: [
          {
            url: '/uploads/big.png',
            width: 3000,
            height: 2000,
            formats: {
              medium: { url: '/uploads/medium_big.png', width: 750, height: 500 },
              thumbnail: { url: '/uploads/thumbnail_big.png', width: 245, height: 163 },
            },
          },
          { url: '/uploads/plain.png', width: 600, height: 400 },
        ],
      }),
    ]);
    expect(rooms[0]?.paintings[0]?.thumbSrc).toContain('/uploads/medium_big.png');
    expect(rooms[0]?.paintings[1]?.thumbSrc).toBeUndefined();
  });

  it('skips entries without any photo', () => {
    const rooms = roomsFromGalleries([galleryEntry({ title: 'Vide' })]);
    expect(rooms).toHaveLength(0);
  });
});

describe('galleryWallRooms', () => {
  it('flattens entries and Painting entries into one deduped hang', () => {
    const rooms = galleryWallRooms(
      [
        galleryEntry({
          title: 'Galerie',
          gallery: [{ url: '/uploads/shared.png', width: 4, height: 3 }],
        }),
      ],
      paintingsFromPaintings([
        {
          title: 'Doublon',
          image: { url: '/uploads/shared.png', width: 4, height: 3 },
        },
        {
          title: 'La Baigneuse',
          description: 'Huile sur toile',
          date: '09/26',
          image: { url: '/uploads/toile.png', alternativeText: 'Alt ignoré', width: 4, height: 3 },
        },
      ]),
    );
    expect(rooms).toHaveLength(1);
    expect(rooms[0]?.paintings.map((p) => p.title)).toEqual(['Doublon', 'La Baigneuse']);
    expect(rooms[0]?.paintings[1]).toMatchObject({
      description: 'Huile sur toile',
      date: '09/26',
    });
  });

  it('merges entry wedding flags onto the gallery copy of the same image', () => {
    const rooms = galleryWallRooms(
      [
        galleryEntry({
          gallery: [{ url: '/uploads/shared.png', width: 4, height: 3 }],
        }),
      ],
      paintingsFromPaintings([
        {
          title: 'Toile du mariage',
          image: { url: '/uploads/shared.png', width: 4, height: 3 },
          wedding: { date: '09/26', place: 'Provence' },
        },
      ]),
    );
    expect(rooms[0]?.paintings).toHaveLength(1);
    expect(rooms[0]?.paintings[0]).toMatchObject({
      title: 'Toile du mariage',
      wedding: true,
      weddingDate: '09/26',
    });
  });
});

describe('galleryWallRooms painting order', () => {
  const painting = (title: string, weddingDate?: string) => ({
    src: `/uploads/${title}.png`,
    alt: title,
    title,
    ...(weddingDate ? { wedding: true, weddingDate } : {}),
  });

  it('centres the wedding block, most recent wedding at the centre', () => {
    const rooms = galleryWallRooms(
      [],
      [
        painting('u1'),
        painting('u2'),
        painting('L1', '01/25'),
        painting('u3'),
        painting('u4'),
        painting('L2', '09/26'),
      ],
    );
    expect(rooms[0]?.paintings.map((p) => p.title)).toEqual(['u1', 'u2', 'L2', 'L1', 'u3', 'u4']);
  });

  it('alternates older weddings around the most recent one', () => {
    const rooms = galleryWallRooms(
      [],
      [painting('w2024', '05/24'), painting('w2026', '06/26'), painting('w2025', '07/25')],
    );
    expect(rooms[0]?.paintings.map((p) => p.title)).toEqual(['w2024', 'w2026', 'w2025']);
  });

  it('reads bare-year wedding dates as recency too', () => {
    const rooms = galleryWallRooms([], [painting('old', '09/25'), painting('new', '2026')]);
    expect(rooms[0]?.paintings.map((p) => p.title)).toEqual(['new', 'old']);
  });

  it('leaves order unchanged when none or all paintings are linked', () => {
    const unlinked = galleryWallRooms([], [painting('a'), painting('b'), painting('c')]);
    expect(unlinked[0]?.paintings.map((p) => p.title)).toEqual(['a', 'b', 'c']);
    const linked = galleryWallRooms([], [painting('a', '01/26'), painting('b', '01/26')]);
    expect(linked[0]?.paintings.map((p) => p.title)).toEqual(['a', 'b']);
  });
});

describe('paintingsFromPaintings', () => {
  it('lets entry title/description win over image alt/caption, skips imageless', () => {
    const paintings = paintingsFromPaintings([
      {
        title: 'Titre officiel',
        description: 'Sous-titre officiel',
        date: '12/25',
        image: {
          url: '/uploads/a.png',
          alternativeText: 'Texte alternatif',
          caption: 'Légende',
          width: 4,
          height: 3,
        },
      },
      { title: 'Sans image' },
      { image: { url: '/uploads/b.png', caption: 'Seule légende', width: 4, height: 3 } },
    ]);
    expect(paintings).toHaveLength(2);
    expect(paintings[0]).toMatchObject({
      title: 'Titre officiel',
      alt: 'Titre officiel',
      description: 'Sous-titre officiel',
      date: '12/25',
    });
    expect(paintings[0]?.wedding).toBeUndefined();
    expect(paintings[1]?.description).toBe('Seule légende');
    expect(paintings[1]?.date).toBeUndefined();
  });

  it('passes through a known painting type and drops unknown ones', () => {
    const paintings = paintingsFromPaintings([
      { type: 'live', image: { url: '/uploads/a.png', width: 4, height: 3 } },
      { type: 'atelier', image: { url: '/uploads/b.png', width: 4, height: 3 } },
      { type: 'bogus', image: { url: '/uploads/c.png', width: 4, height: 3 } },
    ]);
    expect(paintings.map((painting) => painting.type)).toEqual(['live', 'atelier', undefined]);
  });

  it('falls back to the wedding date and appends its place to the subtitle', () => {
    const paintings = paintingsFromPaintings([
      {
        title: 'Toile du mariage',
        description: 'Huile sur toile',
        image: { url: '/uploads/a.png', width: 4, height: 3 },
        wedding: { date: '09/26', place: 'Provence' },
      },
      {
        title: 'Toile datée',
        date: '01/25',
        image: { url: '/uploads/b.png', width: 4, height: 3 },
        wedding: { date: '09/26', place: 'Provence' },
      },
    ]);
    expect(paintings[0]).toMatchObject({
      date: '09/26',
      description: 'Huile sur toile ● Provence',
    });
    expect(paintings[0]?.wedding).toBe(true);
    expect(paintings[0]?.weddingDate).toBe('09/26');
    // The painting's own date still wins over the wedding's.
    expect(paintings[1]?.date).toBe('01/25');
    expect(paintings[1]?.description).toBe('Provence');
  });
});

describe('paintingsFromStationeries', () => {
  const img = (name: string) => ({ url: `/uploads/${name}.png`, width: 4, height: 3 });
  const weddingA = { documentId: 'w-a', title: 'Sophie & Marc', date: '09/26', place: 'Provence' };
  const weddingB = { documentId: 'w-b', title: 'Julie & Thomas', date: '12/26', place: 'Vaucluse' };

  it('orders by wedding then canonical type, labels by type, subtitles by wedding', () => {
    const paintings = paintingsFromStationeries([
      { type: 'nom', image: img('nom-a'), wedding: weddingA },
      { type: 'invitation', image: img('inv-b'), wedding: weddingB },
      { type: 'faire-part', image: img('fp-a'), wedding: weddingA },
      {
        type: 'illustration',
        title: 'Aquarelle du château',
        image: img('illu-b'),
        wedding: weddingB,
      },
      { type: 'menu', image: img('orphelin') },
      { type: 'menu' },
    ]);
    expect(paintings.map((painting) => painting.title)).toEqual([
      'Faire-part',
      'Nom',
      'Invitation',
      'Aquarelle du château',
      'Menu',
    ]);
    expect(paintings[0]?.description).toBe('Sophie & Marc ● 09/26 · Provence');
    expect(paintings[4]?.description).toBeUndefined();
  });

  it('labels plan-de-table with a space', () => {
    const paintings = paintingsFromStationeries([
      { type: 'plan-de-table', image: img('plan'), wedding: weddingA },
    ]);
    expect(paintings[0]?.title).toBe('Plan de table');
  });
});

describe('camera flight math', () => {
  const from = { scale: 1, tx: 100, ty: 50 };
  const to = { scale: 3, tx: -400, ty: -800 };
  const vw = 1280;
  const vh = 720;

  it('flightDuration is bounded and symmetric in/out', () => {
    expect(flightDuration(from, from, vw, vh)).toBe(450);
    expect(flightDuration(from, to, vw, vh)).toBe(flightDuration(to, from, vw, vh));
    expect(flightDuration(from, to, vw, vh)).toBeGreaterThan(450);
    const far = { scale: 40, tx: -20000, ty: -20000 };
    expect(flightDuration(from, far, vw, vh)).toBe(1100);
  });
});
