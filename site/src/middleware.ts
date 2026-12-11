import type { MiddlewareHandler } from 'astro';

// Replaces the nginx `map $host $robots_tag` block (see deleted
// site/nginx.conf): staging responses carry noindex, prod stays clean.
// The draft preview route sets its own header; this only covers the rest.
export const onRequest: MiddlewareHandler = async ({ request }, next) => {
  const response = await next();
  if (new URL(request.url).hostname === 'staging.atelierlimoun.fr') {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return response;
};
