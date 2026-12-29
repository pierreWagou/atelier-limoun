import { afterEach, describe, expect, it, vi } from 'vitest';

function fakeDocument() {
  const target = new EventTarget();
  const remove = vi.fn();
  const removeAttribute = vi.fn();
  Object.assign(target, {
    body: { classList: { remove } },
    documentElement: { removeAttribute },
  });
  return {
    document: target,
    remove,
    removeAttribute,
    swap: () => target.dispatchEvent(new Event('astro:before-swap')),
  };
}

async function loadLifecycle() {
  vi.resetModules();
  const fake = fakeDocument();
  vi.stubGlobal('document', fake.document);
  const lifecycle = await import('./page-lifecycle');
  return { ...lifecycle, ...fake };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('pageSignal', () => {
  it('hands out one live signal per page view', async () => {
    const { pageSignal } = await loadLifecycle();
    const first = pageSignal();
    expect(pageSignal()).toBe(first);
    expect(first.aborted).toBe(false);
  });

  it('starts a fresh signal after the swap', async () => {
    const { pageSignal, swap } = await loadLifecycle();
    const first = pageSignal();
    swap();
    expect(first.aborted).toBe(true);
    const second = pageSignal();
    expect(second).not.toBe(first);
    expect(second.aborted).toBe(false);
    expect(pageSignal()).toBe(second);
  });
});

describe('onPageCleanup', () => {
  it('runs the cleanup exactly once when the swap aborts the signal', async () => {
    const { onPageCleanup, swap } = await loadLifecycle();
    const cleanup = vi.fn();
    onPageCleanup(cleanup);
    expect(cleanup).not.toHaveBeenCalled();
    swap();
    expect(cleanup).toHaveBeenCalledTimes(1);

    swap();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('keeps cleanups registered after a swap pending until the next one', async () => {
    const { onPageCleanup, swap } = await loadLifecycle();
    const first = vi.fn();
    onPageCleanup(first);
    swap();
    const second = vi.fn();
    onPageCleanup(second);
    expect(second).not.toHaveBeenCalled();
    swap();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe('swap teardown', () => {
  it('removes page locks left on body and html', async () => {
    const { remove, removeAttribute, swap } = await loadLifecycle();
    swap();
    expect(remove).toHaveBeenCalledWith('wall-up', 'is-past');
    expect(removeAttribute).toHaveBeenCalledWith('data-trail-waiting');
  });
});
