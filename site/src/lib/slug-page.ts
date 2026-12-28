import { type Painting, paintingsFromPaintings, paintingsFromStationeries } from './gallery';
import {
  getGalleries,
  getGlobal,
  getHome,
  getPage,
  getPaintings,
  getService,
  getServiceSettings,
  getStationeries,
  type StrapiFetchOpts,
  type StrapiService,
} from './strapi';

export async function carouselPaintingsForService(
  service: StrapiService | null | undefined,
  opts?: StrapiFetchOpts,
): Promise<Painting[] | undefined> {
  if (service?.slug === 'toiles' || service?.slug === 'paintings') {
    return paintingsFromPaintings(await getPaintings(opts).catch(() => []));
  }
  if (service?.slug === 'papeterie' || service?.slug === 'stationery') {
    return paintingsFromStationeries(await getStationeries(opts).catch(() => []));
  }
  return undefined;
}

export async function resolveSlugPage(slug: string | undefined, opts?: StrapiFetchOpts) {
  const service = slug ? await getService(slug, opts).catch(() => null) : null;
  const page = service || !slug ? null : await getPage(slug, opts).catch(() => null);
  const global = service ? await getGlobal(opts).catch(() => null) : null;
  const serviceSettings = service ? await getServiceSettings(opts).catch(() => null) : null;
  const galleries = service ? await getGalleries(opts).catch(() => []) : [];
  const home = service ? await getHome(opts).catch(() => null) : null;
  const carouselPaintings = await carouselPaintingsForService(service, opts);
  return { service, page, global, serviceSettings, galleries, home, carouselPaintings };
}
