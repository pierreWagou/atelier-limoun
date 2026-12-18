import { createSign } from 'node:crypto';

const REBUILD_URL = process.env.SITE_REBUILD_URL;
// Legacy fallback: fine-grained PAT. Kept so rollbacks to older images work
// until the App path is verified on both lanes, then deleted from Dokploy.
const REBUILD_PAT = process.env.SITE_REBUILD_TOKEN;
const APP_ID = process.env.GITHUB_APP_ID;
const APP_INSTALLATION_ID = process.env.GITHUB_APP_INSTALLATION_ID;
// Dokploy env values are single-line: the PEM is pasted with literal \n.
const APP_PRIVATE_KEY = (process.env.GITHUB_APP_PRIVATE_KEY ?? '').replace(/\\n/g, '\n');
// Which branch the site rebuilds from: staging CMS points at staging,
// prod CMS at main (set SITE_REBUILD_REF there). Same code path, different content baked in.
const REBUILD_REF = process.env.SITE_REBUILD_REF ?? 'staging';

// Installation tokens live 1h; refresh 5min early so a publish never races expiry.
let cachedToken: { value: string; expiresAtMs: number } | undefined;

async function githubAppToken(): Promise<string | undefined> {
  if (!APP_ID || !APP_INSTALLATION_ID || !APP_PRIVATE_KEY) return undefined;

  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAtMs > Date.now() + 300_000) return cachedToken.value;

  const b64url = (s: string) => Buffer.from(s).toString('base64url');
  // GitHub rejects JWTs issued in the future; the -60s skew absorbs clock drift.
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iat: nowSec - 60, exp: nowSec + 540, iss: APP_ID }));
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${claims}`)
    .sign(APP_PRIVATE_KEY)
    .toString('base64url');

  const res = await fetch(
    `https://api.github.com/app/installations/${APP_INSTALLATION_ID}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'atelier-limoun-cms',
        Authorization: `Bearer ${header}.${claims}.${signature}`,
      },
    },
  );
  if (!res.ok) throw new Error(`app token request failed: ${res.status} ${res.statusText}`);
  const { token, expires_at } = (await res.json()) as { token: string; expires_at: string };
  cachedToken = { value: token, expiresAtMs: new Date(expires_at).getTime() };
  return token;
}

async function rebuildBearer(): Promise<string | undefined> {
  try {
    const appToken = await githubAppToken();
    if (appToken) return appToken;
  } catch (err) {
    strapi.log.warn(`GitHub App auth failed, falling back to SITE_REBUILD_TOKEN: ${err}`);
  }
  return REBUILD_PAT || undefined;
}

export async function triggerSiteRebuild(): Promise<boolean> {
  if (!REBUILD_URL) {
    strapi.log.warn('Skipping site rebuild trigger: SITE_REBUILD_URL is not set');
    return false;
  }
  try {
    const bearer = await rebuildBearer();
    const res = await fetch(REBUILD_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify({ ref: REBUILD_REF }),
    });
    if (!res.ok) throw new Error(`dispatch failed: ${res.status} ${res.statusText}`);
    strapi.log.info(`Site rebuild triggered: ${REBUILD_URL} (ref ${REBUILD_REF})`);
    return true;
  } catch (err) {
    strapi.log.error(`Failed to trigger site rebuild: ${err}`);
    return false;
  }
}
