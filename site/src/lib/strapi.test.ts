import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const STRAPI = 'http://strapi.test';

function mockFetchOnce(payload: unknown, ok = true, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok,
      status,
      statusText: ok ? 'OK' : 'Error',
      json: () => Promise.resolve(payload),
      text: () => Promise.resolve(JSON.stringify(payload)),
    }),
  );
}

async function loadClient() {
  vi.resetModules();
  return import('./strapi');
}

beforeEach(() => {
  vi.stubEnv('STRAPI_URL', STRAPI);
  vi.stubEnv('STRAPI_TOKEN', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('mediaUrl', () => {
  it('prefixes relative URLs with the Strapi origin', async () => {
    const { mediaUrl } = await loadClient();
    expect(mediaUrl({ url: '/uploads/cat.jpg' })).toBe(`${STRAPI}/uploads/cat.jpg`);
  });

  it('leaves absolute URLs untouched', async () => {
    const { mediaUrl } = await loadClient();
    expect(mediaUrl({ url: 'https://cdn.example.com/cat.jpg' })).toBe(
      'https://cdn.example.com/cat.jpg',
    );
  });

  it('returns undefined for missing media', async () => {
    const { mediaUrl } = await loadClient();
    expect(mediaUrl(undefined)).toBeUndefined();
    expect(mediaUrl(null)).toBeUndefined();
    expect(mediaUrl({ url: '' })).toBeUndefined();
  });
});

describe('strapiFetch', () => {
  it('calls the expected endpoint without auth headers by default', async () => {
    mockFetchOnce({ data: [] });
    const { getGalleries } = await loadClient();
    await getGalleries();
    expect(fetch).toHaveBeenCalledWith(
      `${STRAPI}/api/galleries?sort=order:asc&populate=coverImage&populate=gallery`,
      { headers: {} },
    );
  });

  it('sends a bearer token when STRAPI_TOKEN is set', async () => {
    vi.stubEnv('STRAPI_TOKEN', 'my-token');
    mockFetchOnce({ data: [] });
    const { getGalleries } = await loadClient();
    await getGalleries();
    expect(fetch).toHaveBeenCalledWith(expect.any(String), {
      headers: { Authorization: 'Bearer my-token' },
    });
  });

  it('throws on non-OK responses', async () => {
    mockFetchOnce({}, false, 500);
    const { getHome } = await loadClient();
    await expect(getHome()).rejects.toThrow(
      /Strapi \/home\?populate=heroImage&populate=seoImage failed: 500/,
    );
  });

  it('returns the payload data', async () => {
    mockFetchOnce({ data: { title: 'Atelier Limoun' } });
    const { getHome } = await loadClient();
    const home = await getHome();
    expect(home.title).toBe('Atelier Limoun');
  });
});

describe('upload files', () => {
  it('resolves a motif file by name, newest first', async () => {
    mockFetchOnce([{ url: '/uploads/Picto_Noir_78916b57a9.png', name: 'citron-noir.png' }]);
    const { getUploadFile } = await loadClient();
    const file = await getUploadFile('citron-noir');
    expect(fetch).toHaveBeenCalledWith(
      `${STRAPI}/api/upload/files?filters[name][$containsi]=citron-noir&fields=name,url,width,height&sort=createdAt:desc`,
      { headers: {} },
    );
    expect(file?.url).toBe('/uploads/Picto_Noir_78916b57a9.png');
  });

  it('returns undefined when no file matches', async () => {
    mockFetchOnce([]);
    const { getUploadFile } = await loadClient();
    await expect(getUploadFile('introuvable')).resolves.toBeUndefined();
  });
});

describe('slug queries', () => {
  it('URL-encodes the slug in service lookups', async () => {
    mockFetchOnce({ data: [] });
    const { getService } = await loadClient();
    await getService('café & thé');
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('filters[slug][$eq]=caf%C3%A9%20%26%20th%C3%A9'),
      expect.anything(),
    );
  });

  it('fetches the service list with hero images', async () => {
    mockFetchOnce({ data: [] });
    const { getServices } = await loadClient();
    await getServices();
    expect(fetch).toHaveBeenCalledWith(
      `${STRAPI}/api/services?fields=title,slug,navLabel,cardTitle,intro,excerpt,kicker,order,folder,showInGallery&sort=order:asc&populate=heroImage`,
      { headers: {} },
    );
  });

  it('returns null when the service slug is unknown', async () => {
    mockFetchOnce({ data: [] });
    const { getService } = await loadClient();
    await expect(getService('inconnu')).resolves.toBeNull();
  });

  it('appends the locale param for non-default locales only', async () => {
    mockFetchOnce({ data: { title: 'Welcome' } });
    const { getHome } = await loadClient();
    await getHome({ locale: 'en' });
    expect(fetch).toHaveBeenCalledWith(
      `${STRAPI}/api/home?populate=heroImage&populate=seoImage&locale=en`,
      { headers: {} },
    );
    mockFetchOnce({ data: { title: 'Bienvenue' } });
    await getHome({ locale: 'fr' });
    expect(fetch).toHaveBeenCalledWith(`${STRAPI}/api/home?populate=heroImage&populate=seoImage`, {
      headers: {},
    });
  });

  it('appends the status param when requested', async () => {
    mockFetchOnce({ data: { title: 'Brouillon' } });
    const { getHome } = await loadClient();
    await getHome({ status: 'draft', token: 'preview-token' });
    expect(fetch).toHaveBeenCalledWith(
      `${STRAPI}/api/home?populate=heroImage&populate=seoImage&status=draft`,
      {
        headers: { Authorization: 'Bearer preview-token' },
      },
    );
  });
});
