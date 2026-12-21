import type { MiddlewareHandler } from 'astro';

// Staging noindex for SSR responses (the preview route sets its own header).
// NOTE: prerendered pages bypass Astro middleware entirely in the standalone
// Node adapter (sirv serves them directly), so static staging pages are
// covered at the edge by the `staging-noindex` Cloudflare Worker route —
// see docs/deploy.md. This middleware is defense in depth for server routes.
// Behind Dokploy/Cloudflare the request URL hostname is the internal one,
// so staging detection reads the forwarded host headers instead.
function isStaging(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';
  const host = forwarded.split(',')[0]?.trim().toLowerCase() ?? '';
  return host.startsWith('staging.');
}

export const onRequest: MiddlewareHandler = async (context, next) => {
  // Only SSR routes (preview) reach this in production; prerendered pages
  // bypass middleware entirely. Checking headers on those in dev makes
  // Astro warn that headers are unavailable on prerendered pages, so gate
  // on the path before reading any header.
  if (new URL(context.request.url).pathname !== '/preview') return next();
  if (!isStaging(context.request)) return next();
  const response = await next();
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
};
