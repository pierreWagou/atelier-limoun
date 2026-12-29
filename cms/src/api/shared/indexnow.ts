import { contentPathname, docSlug } from './frontend-urls';

export async function triggerIndexNow(uid: string, document: unknown, siteUrl: string | undefined) {
  const key = process.env.INDEXNOW_KEY;
  if (!key || !siteUrl) return;

  const pathname = contentPathname(uid, docSlug(document));
  if (!pathname) return;

  const pageUrl = `${siteUrl.replace(/\/+$/, '')}${pathname}`;
  const payload = {
    host: new URL(siteUrl).host,
    key,
    keyLocation: `${siteUrl.replace(/\/+$/, '')}/${key}.txt`,
    urlList: [pageUrl],
  };

  try {
    const res = await fetch('https://api.indexnow.org/IndexNow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      strapi.log.info(`IndexNow announced ${pageUrl}`);
    } else {
      strapi.log.warn(`IndexNow dispatch failed: ${res.status} ${res.statusText}`);
    }
  } catch (err) {
    strapi.log.error(`IndexNow dispatch failed, will retry on next publish: ${err}`);
  }
}
