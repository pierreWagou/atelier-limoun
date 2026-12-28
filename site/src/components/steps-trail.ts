import { onPageCleanup, pageSignal } from '../lib/page-lifecycle';

const STOPS = [0.05, 0.0925, 0.3475, 0.6244];
const BLOB_STOPS = [0.0994, 0.2206, 0.4744, 0.8019, 0.8313];
const STOP_VALUES = [0, 0, ...STOPS, 1, 1];

const STOP_KEYS = [0, 0.35, 0.44, 0.59, 0.74, 0.86, 0.92, 1];

const FONT_GATE_TIMEOUT = 600;

export function initStepsTrail() {
  const root = document.querySelector<HTMLElement>('[data-steps-trail]');
  const path = root?.querySelector<SVGPathElement>('.steps-thread path.cls-1');
  const track = root?.querySelector<HTMLElement>('.steps-track');
  const stage = root?.querySelector<HTMLElement>('.steps-stage');
  const cards = root ? Array.from(root.querySelectorAll<HTMLElement>('.steps-card')) : [];
  const blobEls = root ? Array.from(root.querySelectorAll<SVGImageElement>('.steps-blob')) : [];
  if (!root || !path || !track || !stage) return;
  if (root.dataset.stepsTrailBound) return;
  root.dataset.stepsTrailBound = '1';
  const signal = pageSignal();

  const scene = root.querySelector<HTMLElement>('.steps-scene');
  if (scene && scene.clientHeight < 560) root.dataset.compact = 'true';

  const mobileMq = matchMedia('(max-width: 47.9375rem)');
  const svgWrap = root.querySelector<HTMLElement>('.steps-svg');
  const freezeHeights = () => {
    const stageH = stage.offsetHeight;
    const factor = track.offsetHeight / Math.max(1, stageH);
    stage.style.height = `${stageH}px`;
    track.style.height = `${Math.round(stageH * factor)}px`;
    if (svgWrap) svgWrap.style.width = `${svgWrap.offsetWidth}px`;

    const cs = getComputedStyle(stage);
    stage.style.setProperty('--steps-pin-top', cs.paddingTop);
    stage.style.paddingBottom = cs.paddingBottom;
    const titleEl = root.querySelector<HTMLElement>('.steps-title');
    if (scene && titleEl) {
      const gap = Math.max(
        0,
        Math.round(scene.getBoundingClientRect().top - titleEl.getBoundingClientRect().bottom),
      );
      stage.style.setProperty('--steps-title-gap', `${gap}px`);
    }
  };
  const unfreezeHeights = () => {
    stage.style.height = '';
    track.style.height = '';
    if (svgWrap) svgWrap.style.width = '';
    stage.style.removeProperty('--steps-pin-top');
    stage.style.removeProperty('--steps-title-gap');
    stage.style.paddingBottom = '';
  };
  if (mobileMq.matches) freezeHeights();
  const onMobileChange = (e: MediaQueryListEvent) =>
    e.matches ? freezeHeights() : unfreezeHeights();
  mobileMq.addEventListener('change', onMobileChange, { signal });

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let value = 1;
  let velocity = 0;
  let target = 1;
  let springRaf = 0;
  let lastT = 0;
  let stopScroll: VoidFunction | null = null;

  const mapProgress = (s: number) => {
    if (s <= 0) return STOP_VALUES[0];
    for (let k = 1; k < STOP_KEYS.length; k += 1) {
      if (s <= STOP_KEYS[k]) {
        const t = (s - STOP_KEYS[k - 1]) / (STOP_KEYS[k] - STOP_KEYS[k - 1]);
        return STOP_VALUES[k - 1] + (STOP_VALUES[k] - STOP_VALUES[k - 1]) * t;
      }
    }
    return 1;
  };

  const applyStops = () => {
    root.dataset.reveal = 'end';
    cards.forEach((card, k) => {
      card.style.setProperty('--t', STOPS[k].toFixed(4));
    });
    blobEls.forEach((el, k) => {
      el.style.setProperty('--tb', BLOB_STOPS[k].toFixed(4));
    });
  };

  const render = (v: number) => {
    root.style.setProperty('--p', v.toFixed(4));
  };

  const progress = () => {
    const vh = stage.offsetHeight;
    return Math.min(1, Math.max(0, (vh - track.getBoundingClientRect().top) / track.offsetHeight));
  };

  const stepSpring = (t: number) => {
    const dt = Math.min(0.032, (t - lastT) / 1000 || 0.016);
    lastT = t;
    for (let i = 0; i < 2; i += 1) {
      const acc = 180 * (target - value) - 24 * velocity;
      velocity += acc * (dt / 2);
      value += velocity * (dt / 2);
    }
    render(value);
    if (Math.abs(target - value) > 0.0005 || Math.abs(velocity) > 0.0005) {
      springRaf = requestAnimationFrame(stepSpring);
    } else {
      value = target;
      velocity = 0;
      springRaf = 0;
      render(value);
    }
  };

  const retarget = () => {
    target = mapProgress(progress());
    if (!springRaf) {
      lastT = performance.now();
      springRaf = requestAnimationFrame(stepSpring);
    }
  };

  const onScroll = () => retarget();

  const disarm = () => {
    stopScroll?.();
    stopScroll = null;
    if (springRaf) cancelAnimationFrame(springRaf);
    springRaf = 0;
    root.style.removeProperty('--p');
  };

  const arm = () => {
    if (stopScroll || reduce.matches || signal.aborted) return;
    applyStops();
    target = mapProgress(progress());
    value = target;
    velocity = 0;
    render(value);
    addEventListener('scroll', onScroll, { passive: true, signal });
    stopScroll = () => removeEventListener('scroll', onScroll);
  };

  if (!reduce.matches) {
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            arm();
          }
        },
        { rootMargin: '100% 0px 100% 0px' },
      );
      io.observe(track);
      onPageCleanup(() => io.disconnect());
    } else {
      arm();
    }
  }

  if (!reduce.matches) root.style.setProperty('--p', '0');
  delete document.documentElement.dataset.trailWaiting;
  delete document.documentElement.dataset.trailFailed;
  reduce.addEventListener('change', () => (reduce.matches ? disarm() : arm()), { signal });
  addEventListener(
    'resize',
    () => {
      if (stopScroll) render(value);
    },
    { signal },
  );
  onPageCleanup(() => {
    disarm();
  });

  root.dataset.fonts = 'pending';
  const fontsDone = () => {
    if (signal.aborted) return;
    root.dataset.fonts = 'ready';
  };
  Promise.race([
    document.fonts.ready,
    new Promise((resolve) => setTimeout(resolve, FONT_GATE_TIMEOUT)),
  ]).then(fontsDone, fontsDone);
}
