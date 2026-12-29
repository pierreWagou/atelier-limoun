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

    document.body.classList.remove('wall-up', 'is-past');
    document.documentElement.removeAttribute('data-trail-waiting');
  });
}
