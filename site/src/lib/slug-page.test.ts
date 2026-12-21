import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getService: vi.fn(),
  getPage: vi.fn(),
  getGlobal: vi.fn(),
  getServiceSettings: vi.fn(),
  getGalleries: vi.fn(),
  getHome: vi.fn(),
  getPaintings: vi.fn(),
  getStationeries: vi.fn(),
}));

vi.mock('./strapi', () => ({
  ...mocks,
  // gallery.ts (unchanged transform) only needs these two at runtime here.
  mediaUrl: (image?: { url?: string | null } | null) => image?.url ?? undefined,
  srcSetFor: () => undefined,
}));

import { resolveSlugPage } from './slug-page';

const opts = { locale: 'fr' as const };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getService.mockResolvedValue(null);
  mocks.getPage.mockResolvedValue(null);
  mocks.getGlobal.mockResolvedValue({ documentId: 'global' });
  mocks.getServiceSettings.mockResolvedValue({});
  mocks.getGalleries.mockResolvedValue([]);
  mocks.getHome.mockResolvedValue({ documentId: 'home' });
  mocks.getPaintings.mockResolvedValue([]);
  mocks.getStationeries.mockResolvedValue([]);
});

describe('resolveSlugPage', () => {
  it('service wins over a page with the same slug and hangs Painting entries on toiles', async () => {
    mocks.getService.mockResolvedValue({ documentId: 's1', slug: 'toiles' });
    mocks.getPaintings.mockResolvedValue([
      { title: 'La toile', image: { url: '/uploads/toile.png' } },
    ]);
    const resolved = await resolveSlugPage('toiles', opts);
    expect(resolved.service?.slug).toBe('toiles');
    expect(resolved.page).toBeNull();
    expect(mocks.getPage).not.toHaveBeenCalled();
    expect(resolved.carouselPaintings?.map((painting) => painting.title)).toEqual(['La toile']);
    expect(mocks.getStationeries).not.toHaveBeenCalled();
    // Service-only extras load for a service slug.
    expect(resolved.global?.documentId).toBe('global');
    expect(resolved.home?.documentId).toBe('home');
    expect(mocks.getGalleries).toHaveBeenCalledWith(opts);
  });

  it('hangs Stationery entries on papeterie (and Painting entries on paintings)', async () => {
    mocks.getService.mockResolvedValue({ documentId: 's2', slug: 'papeterie' });
    mocks.getStationeries.mockResolvedValue([
      { type: 'menu', image: { url: '/uploads/menu.png' } },
    ]);
    const resolved = await resolveSlugPage('papeterie', opts);
    expect(resolved.carouselPaintings?.map((painting) => painting.title)).toEqual(['Menu']);
    expect(mocks.getPaintings).not.toHaveBeenCalled();

    mocks.getService.mockResolvedValue({ documentId: 's3', slug: 'paintings' });
    mocks.getPaintings.mockResolvedValue([
      { title: 'Canvas', image: { url: '/uploads/canvas.png' } },
    ]);
    const english = await resolveSlugPage('paintings', opts);
    expect(english.carouselPaintings?.map((painting) => painting.title)).toEqual(['Canvas']);
  });

  it('leaves the carousel source undefined for other service slugs', async () => {
    mocks.getService.mockResolvedValue({ documentId: 's4', slug: 'mariage' });
    const resolved = await resolveSlugPage('mariage', opts);
    expect(resolved.service?.slug).toBe('mariage');
    expect(resolved.carouselPaintings).toBeUndefined();
    expect(mocks.getPaintings).not.toHaveBeenCalled();
    expect(mocks.getStationeries).not.toHaveBeenCalled();
  });

  it('falls back to a page slug without loading the service-only extras', async () => {
    mocks.getPage.mockResolvedValue({ documentId: 'p1', slug: 'a-propos' });
    const resolved = await resolveSlugPage('a-propos', opts);
    expect(resolved.service).toBeNull();
    expect(resolved.page?.slug).toBe('a-propos');
    expect(resolved.carouselPaintings).toBeUndefined();
    expect(mocks.getGlobal).not.toHaveBeenCalled();
    expect(mocks.getServiceSettings).not.toHaveBeenCalled();
    expect(mocks.getGalleries).not.toHaveBeenCalled();
    expect(mocks.getHome).not.toHaveBeenCalled();
  });

  it('resolves to nulls for an unknown or missing slug', async () => {
    const unknown = await resolveSlugPage('inconnu', opts);
    expect(unknown.service).toBeNull();
    expect(unknown.page).toBeNull();

    vi.clearAllMocks();
    const missing = await resolveSlugPage(undefined, opts);
    expect(missing).toMatchObject({ service: null, page: null, galleries: [] });
    expect(mocks.getService).not.toHaveBeenCalled();
    expect(mocks.getPage).not.toHaveBeenCalled();
  });
});
