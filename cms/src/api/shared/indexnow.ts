import { contentPathname, docSlug } from './frontend-urls';

// IndexNow (Bing, Yandex, Naver, Seznam — not Google): notify participating
// engines the moment a page is published instead of waiting for recrawl.
// Dormant unless INDEXNOW_KEY is set (prod only — staging is noindexed, so
// submitting its URLs would be noise). The key doubles as the key-file name:
// <key>.txt must be served at the site root: the file lives at
// site/public/<key>.txt (tracked — deleting it breaks IndexNow key
// verification) and must match INDEXNOW_KEY exactly.
// Never throws: indexing must never break publishing.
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
