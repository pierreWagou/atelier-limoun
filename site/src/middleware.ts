import type { MiddlewareHandler } from 'astro';

function isStaging(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';
  const host = forwarded.split(',')[0]?.trim().toLowerCase() ?? '';
  return host.startsWith('staging.');
}

export const onRequest: MiddlewareHandler = async (context, next) => {
  if (new URL(context.request.url).pathname !== '/preview') return next();
  if (!isStaging(context.request)) return next();
  const response = await next();
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
};
