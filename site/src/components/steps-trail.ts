// Scroll-scrubbed "Fonctionnement" thread (Steps.astro). The single pen
// stroke of assets/path.svg is inlined with pathLength=1 and revealed by one
// custom property (--p). The stage sits sticky inside a tall track, so the
// drawing is a pure function of scroll position within the page's own
// scrolling journey (the Apple pattern): the scrollbar always represents the
// whole page, flings and momentum land on the state belonging to that
// position, and scrolling back up scrubs the thread in reverse. A
// passive scroll listener supplies progress, a piecewise map turns it
// into reveal fractions, and a small spring integrator gives the ink
// its lag-and-settle feel — no animation library on this page.
// Node fractions are precomputed from the artwork (see STOPS below).
// Reduced motion and no-JS visitors get the static full drawing (the
// track collapses to one viewport there).

import { onPageCleanup, pageSignal } from '../lib/page-lifecycle';

// Reveal thresholds precomputed from assets/path.svg (viewBox 2439x815):
// a 1600-sample nearest-point pass over the thread for the four node
// anchors and five blob centres, with calibrated leads applied — cards
// −0.045 so the perceived pop (mid-fade, ~0.046 of arc after threshold;
// CSS fade spans [t+0.01, t+0.08]) lands on the node centre, blobs +0.03
// as leaf outlines finish after the stem passes their centre. The
// runtime pass cost ~650ms of getPointAtLength() on hard refresh, so
// the fractions are frozen here: recompute if the artwork changes.
// Card placement itself is pure CSS (--card-x/--card-y in global.css).
const STOPS = [0.05, 0.0925, 0.3475, 0.6244];
const BLOB_STOPS = [0.0994, 0.2206, 0.4744, 0.8019, 0.8313];
const STOP_VALUES = [0, 0, ...STOPS, 1, 1];

// Scroll fractions at which the four steps land. The flat head (ink stays 0
// until 0.35 — past the pin-engage fraction, stage/track ≈ 0.31–0.34
// depending on the lvh/svh delta) and flat tail (ink reaches 1 at 0.92,
// before release) guarantee the drawing is fully undone/done while the stage
// is still pinned — never mid-exit — in both scroll directions.
const STOP_KEYS = [0, 0.35, 0.44, 0.59, 0.74, 0.86, 0.92, 1];

// Cards reveal in fallback metrics if the webfonts land after first paint and
// visibly re-wrap mid-reveal; hold them hidden until fonts settle (the
// timeout keeps a font-less visit from hiding content forever).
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

  // Compact typography mode is decided ONCE from the initial scene height and
  // never re-evaluated: keying it to a live max-height media query flipped
  // font sizes mid-scroll whenever mobile browser bars collapsed/expanded.
  const scene = root.querySelector<HTMLElement>('.steps-scene');
  if (scene && scene.clientHeight < 560) root.dataset.compact = 'true';

  // Freeze the section heights in px (mobile only): some engines (iOS WebKit
  // under Firefox) let svh/lvh drift when the browser bars collapse/expand,
  // which rescaled the stage/scene and reflowed the shaped text areas
  // mid-scroll. Measured once here, the inline px sizes override the units
  // for the whole session; cleared if the viewport leaves mobile widths.
  const mobileMq = matchMedia('(max-width: 47.9375rem)');
  const svgWrap = root.querySelector<HTMLElement>('.steps-svg');
  const freezeHeights = () => {
    const stageH = stage.offsetHeight;
    const factor = track.offsetHeight / Math.max(1, stageH);
    stage.style.height = `${stageH}px`;
    track.style.height = `${Math.round(stageH * factor)}px`;
    if (svgWrap) svgWrap.style.width = `${svgWrap.offsetWidth}px`;
    // The vh-based gaps would otherwise still move the scene (and with it
    // every %-positioned card and shape float) when the viewport height
    // changes; freeze their resolved px values as well.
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

  // Piecewise-linear scroll-progress -> reveal map (clamped).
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
    // Thread endpoints decrease in x: it is drawn end-to-start.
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

  // Matches the ['start end', 'end end'] range below: 0 when the track top
  // hits the viewport bottom, 1 when the track bottom does (release).
  const progress = () => {
    const vh = stage.offsetHeight;
    return Math.min(1, Math.max(0, (vh - track.getBoundingClientRect().top) / track.offsetHeight));
  };

  // Velocity spring toward the scroll target: stiffness/damping tuned
  // for roughly the previous library spring's feel (0.4s settle, a
  // whisper of overshoot). Two half-steps keep it stable at low fps.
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

  // Defer arming until the track nears the viewport, so a router
  // arrival paints first and the section still arms ahead of being
  // scrolled into.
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
  // Initial state before reveal: undrawn (--p unset would fall back to
  // the fully-drawn no-JS/RM default and flash the finished pattern
  // before arm() applies the true progress). arm() overwrites this
  // inline value on scroll; disarm() removes it, restoring the static
  // fallback under reduced motion.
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

  // Hold card text until the webfonts have settled (see FONT_GATE_TIMEOUT);
  // the thread itself is metric-independent and draws immediately.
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
