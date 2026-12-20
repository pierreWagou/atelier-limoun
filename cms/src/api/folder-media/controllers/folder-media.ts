// Minimal surface of the Koa context used by the list action.
interface FolderContext {
  query?: {
    folder?: unknown;
  };
  status: number;
  body: unknown;
}

interface FolderRow {
  id: number;
  name: string;
}

interface FileRow {
  url: string;
  name: string;
  alternativeText?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
  mime?: string | null;
  formats?: Record<string, { url: string; width?: number; height?: number }> | null;
}

// Public read-only listing of one media-library folder by name, so the
// site can hang folder-driven carousels at build time without an API
// token. Only image metadata is exposed; uploads stay admin-only.
export default {
  async list(ctx: FolderContext) {
    const folder = typeof ctx.query?.folder === 'string' ? ctx.query.folder.trim() : '';
    if (!folder) {
      ctx.status = 400;
      ctx.body = { error: 'Missing ?folder=name query parameter' };
      return;
    }
    try {
      const found = (await strapi.db.query('plugin::upload.folder').findOne({
        where: { name: folder },
      })) as unknown as FolderRow | null;
      if (!found) {
        ctx.body = { data: [] };
        return;
      }
      const files = (await strapi.db.query('plugin::upload.file').findMany({
        where: { folder: found.id, mime: { $startsWith: 'image/' } },
        select: ['url', 'name', 'alternativeText', 'caption', 'width', 'height', 'mime', 'formats'],
        orderBy: { createdAt: 'asc' },
        limit: 100,
      })) as unknown as FileRow[];
      ctx.body = { data: files };
    } catch (err) {
      strapi.log.error(`Folder media listing failed for "${folder}": ${err}`);
      ctx.status = 500;
      ctx.body = { error: 'Media listing failed' };
    }
  },
};
