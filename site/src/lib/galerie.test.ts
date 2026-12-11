import { describe, expect, it } from 'vitest';
import { roomsFromGaleries } from './galerie';
import type { StrapiEntity } from './strapi';

function galerie(overrides: Partial<StrapiEntity> = {}): StrapiEntity {
  return { documentId: 'doc', ...overrides };
}

describe('roomsFromGaleries', () => {
  it('hangs cover and gallery photos with CMS titles and cartels', () => {
    const rooms = roomsFromGaleries([
      galerie({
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
    const rooms = roomsFromGaleries([
      galerie({
        gallery: [{ url: '/uploads/Toile_Thommy_Julie_d68e3a40b3.png', width: 4, height: 3 }],
      }),
    ]);
    expect(rooms[0]?.paintings[0]?.title).toBe('Toile Thommy Julie');
  });

  it('skips entries without any photo', () => {
    const rooms = roomsFromGaleries([galerie({ title: 'Vide' })]);
    expect(rooms).toHaveLength(0);
  });
});
