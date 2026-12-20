// Router lifecycle owner: one AbortController per page view. Inits grab
// pageSignal() and register listeners/timers/observers against it; on
// astro:before-swap the controller aborts, tearing the outgoing page's
// work down before the incoming page's inits run on astro:after-swap.
let controller: AbortController | null = null;

export function pageSignal(): AbortSignal {
  controller ??= new AbortController();
  return controller.signal;
}

export function onPageCleanup(cleanup: () => void): void {
  pageSignal().addEventListener('abort', cleanup, { once: true });
}

if (typeof document !== 'undefined') {
  document.addEventListener('astro:before-swap', () => {
    controller?.abort();
    controller = null;
    // Page locks set on <body>/<html> do not survive a swap by themselves.
    document.body.classList.remove('wall-up', 'is-past');
    document.documentElement.removeAttribute('data-trail-waiting');
  });
}
