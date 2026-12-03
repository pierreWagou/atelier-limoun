const REBUILD_URL = process.env.SITE_REBUILD_URL;
const REBUILD_TOKEN = process.env.SITE_REBUILD_TOKEN;
// Which branch the site rebuilds from: staging CMS points at staging,
// prod CMS at main (set SITE_REBUILD_REF there). Same code path, different content baked in.
const REBUILD_REF = process.env.SITE_REBUILD_REF ?? 'staging';

export async function triggerSiteRebuild() {
  if (!REBUILD_URL) return;
  try {
    await fetch(REBUILD_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(REBUILD_TOKEN ? { Authorization: `Bearer ${REBUILD_TOKEN}` } : {}),
      },
      body: JSON.stringify({ ref: REBUILD_REF, inputs: { app: 'site' } }),
    });
    strapi.log.info(`Site rebuild triggered: ${REBUILD_URL} (ref ${REBUILD_REF})`);
  } catch (err) {
    strapi.log.error(`Failed to trigger site rebuild: ${err}`);
  }
}
