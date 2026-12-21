import { beforeEach, describe, expect, it, vi } from 'vitest';
import { slugPaths } from './static-paths';
import { getPages, getServices } from './strapi';

vi.mock('./strapi', () => ({
  getPages: vi.fn(),
  getServices: vi.fn(),
}));

const mockGetPages = vi.mocked(getPages);
const mockGetServices = vi.mocked(getServices);

const service = (slug?: string) => ({ documentId: `service-${slug ?? 'none'}`, slug });
const page = (slug?: string) => ({ documentId: `page-${slug ?? 'none'}`, slug });

beforeEach(() => {
  vi.clearAllMocks();
  mockGetPages.mockResolvedValue([]);
  mockGetServices.mockResolvedValue([]);
});

describe('slugPaths', () => {
  it('lists services first, then pages, deduped by slug', async () => {
    mockGetServices.mockResolvedValue([service('toiles'), service('papeterie'), service('toiles')]);
    mockGetPages.mockResolvedValue([page('a-propos'), page('toiles'), page('mentions-legales')]);
    await expect(slugPaths('fr')).resolves.toEqual([
      { params: { slug: 'toiles' } },
      { params: { slug: 'papeterie' } },
      { params: { slug: 'a-propos' } },
      { params: { slug: 'mentions-legales' } },
    ]);
  });

  it('never serves reserved slugs from the CMS (fr)', async () => {
    mockGetServices.mockResolvedValue([service('contact'), service('galerie'), service('toiles')]);
    mockGetPages.mockResolvedValue([page('accueil'), page('a-propos')]);
    await expect(slugPaths('fr')).resolves.toEqual([
      { params: { slug: 'toiles' } },
      { params: { slug: 'a-propos' } },
    ]);
  });

  it('also reserves the English gallery slug (en)', async () => {
    mockGetServices.mockResolvedValue([service('gallery'), service('paintings')]);
    mockGetPages.mockResolvedValue([page('galerie'), page('about')]);
    await expect(slugPaths('en')).resolves.toEqual([
      { params: { slug: 'paintings' } },
      { params: { slug: 'about' } },
    ]);
  });

  it('skips entries without a slug', async () => {
    mockGetServices.mockResolvedValue([service(), service(''), service('toiles')]);
    mockGetPages.mockResolvedValue([page(), page('a-propos')]);
    await expect(slugPaths('fr')).resolves.toEqual([
      { params: { slug: 'toiles' } },
      { params: { slug: 'a-propos' } },
    ]);
  });

  it('fetches both collections for the requested locale', async () => {
    await slugPaths('en');
    expect(mockGetServices).toHaveBeenCalledWith({ locale: 'en' });
    expect(mockGetPages).toHaveBeenCalledWith({ locale: 'en' });
  });

  it('resolves to no paths when the CMS fetches fail', async () => {
    mockGetServices.mockRejectedValue(new Error('down'));
    mockGetPages.mockRejectedValue(new Error('down'));
    await expect(slugPaths('fr')).resolves.toEqual([]);
  });
});
