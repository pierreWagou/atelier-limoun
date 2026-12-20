// Scroll-scrubbed "Fonctionnement" thread (Steps.astro). The single pen
// stroke of assets/path.svg is inlined with pathLength=1 and revealed by one
// custom property (--p). The stage sits sticky inside a tall track, so the
// drawing is a pure function of scroll position within the page's own
// scrolling journey (the Apple pattern): the scrollbar always represents the
// whole page, flings and momentum land on the state belonging to that
// position, and scrolling back up scrubs the thread in reverse. Motion's
// scroll() observer supplies progress, transform() maps it to reveal
// fractions, and a retargeted spring gives the ink its lag-and-settle feel.
// Node fractions are measured from the live path, so replacing the artwork
// file keeps the choreography honest. Reduced motion and no-JS visitors get
// the static full drawing (the track collapses to one viewport there).

import { type AnimationPlaybackControls, animate, motionValue, scroll, transform } from 'motion';
import { onPageCleanup, pageSignal } from '../lib/page-lifecycle';

// Leaf clusters inside the path.svg viewBox (2439x815): x/y drives the reveal
// timing. Card placement is pure CSS (--card-x/--card-y in global.css) because
// desktop and mobile use different coordinate frames (rotated artwork).
const ANCHORS = [
  { x: 391, y: 223 },
  { x: 704, y: 531 },
  { x: 1119, y: 393 },
  { x: 1483, y: 551 },
];

// Pastel wash blobs (designer's color export, segmented per cluster into
// assets/blobs/*.png and injected by Steps.astro): one jade fill per leaf
// cluster, one gold fill on the lemon. Centres drive the fade-in thresholds
// — a blob appears as its leaf outline completes.
const BLOB_CENTRES = [
  { x: 436, y: 188 },
  { x: 773, y: 566 },
  { x: 1181, y: 289 },
  { x: 1536, y: 592 },
  { x: 1635, y: 661 },
];
// Leaf outlines finish a little after the stem's closest approach to the
// node centre; blobs fade in from there (CSS spans 1/20 of arc to full).
const BLOB_LEAD = 0.03;

// Scroll fractions at which the four steps land. The flat head (ink stays 0
// until 0.35 — past the pin-engage fraction, stage/track ≈ 0.31–0.34
// depending on the lvh/svh delta) and flat tail (ink reaches 1 at 0.92,
// before release) guarantee the drawing is fully undone/done while the stage
// is still pinned — never mid-exit — in both scroll directions.
const STOP_KEYS = [0, 0.35, 0.44, 0.59, 0.74, 0.86, 0.92, 1];

const SAMPLES = 1600;
// The thread artwork is identical on every page, so measured stops are
// computed once per session and reused on router arrivals.
let cachedStops: number[] | null = null;
let cachedBlobs: number[] | null = null;
let cachedFromEnd: boolean | null = null;
// Cards reveal in fallback metrics if the webfonts land after first paint and
// visibly re-wrap mid-reveal; hold them hidden until fonts settle (the
// timeout keeps a font-less visit from hiding content forever).
const FONT_GATE_TIMEOUT = 1500;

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
  const draw = motionValue(1);
  let stops: number[] = [];
  let blobStops: number[] = [];
  let map = (n: number) => n;
  let controls: AnimationPlaybackControls | null = null;
  let stopScroll: VoidFunction | null = null;
  let measured = false;

  const measure = () => {
    if (measured) return;
    measured = true;
    if (cachedStops && cachedBlobs && cachedFromEnd !== null) {
      if (cachedFromEnd) root.dataset.reveal = 'end';
      stops = cachedStops;
      blobStops = cachedBlobs;
    } else {
      const len = path.getTotalLength();
      const a = path.getPointAtLength(0);
      const b = path.getPointAtLength(len);
      const fromEnd = b.x < a.x;
      if (fromEnd) root.dataset.reveal = 'end';
      const nearest = ANCHORS.map(() => ({ d: Infinity, f: 0 }));
      const nearestBlob = BLOB_CENTRES.map(() => ({ d: Infinity, f: 0 }));
      for (let i = 0; i <= SAMPLES; i += 1) {
        const f = i / SAMPLES;
        const p = path.getPointAtLength(f * len);
        const reveal = fromEnd ? 1 - f : f;
        ANCHORS.forEach((an, k) => {
          const d = Math.hypot(p.x - an.x, p.y - an.y);
          if (d < nearest[k].d) nearest[k] = { d, f: reveal };
        });
        BLOB_CENTRES.forEach((c, k) => {
          const d = Math.hypot(p.x - c.x, p.y - c.y);
          if (d < nearestBlob[k].d) nearestBlob[k] = { d, f: reveal };
        });
      }
      // Thresholds sit a calibrated lead before closest node approach so the
      // card's perceived pop (mid-fade, ~0.046 of arc after its threshold —
      // the CSS fade spans [t+0.01, t+0.08]) lands on the node centre itself:
      // with no lead the card only became noticeable well after the leaf.
      const ENTRY_LEAD = 0.045;
      stops = nearest.map((n) => Math.max(0.004, n.f - ENTRY_LEAD));
      blobStops = nearestBlob.map((n) => Math.max(0.004, n.f + BLOB_LEAD));
      cachedStops = stops;
      cachedBlobs = blobStops;
      cachedFromEnd = fromEnd;
    }
    map = transform(STOP_KEYS, [0, 0, stops[0], stops[1], stops[2], stops[3], 1, 1], {
      clamp: true,
    });
    cards.forEach((card, k) => {
      card.style.setProperty('--t', stops[k].toFixed(4));
    });
    blobEls.forEach((el, k) => {
      el.style.setProperty('--tb', blobStops[k].toFixed(4));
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

  const disarm = () => {
    stopScroll?.();
    stopScroll = null;
    controls?.stop();
    controls = null;
    root.style.removeProperty('--p');
  };

  const arm = () => {
    if (stopScroll || reduce.matches) return;
    measure();
    stopScroll = scroll(
      (s) => {
        controls?.stop();
        controls = animate(draw, map(s), { type: 'spring', duration: 0.4, bounce: 0.08 });
      },
      { target: track, offset: ['start end', 'end end'] },
    );
    draw.jump(map(progress()));
    render(draw.get());
  };

  // Defer arming (the measure pass blocks the main thread) until the
  // track nears the viewport, so a router arrival paints first and the
  // section still arms ahead of being scrolled into.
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
  // Initial state is applied (or the static RM state needs none): reveal.
  delete document.documentElement.dataset.trailWaiting;
  reduce.addEventListener('change', () => (reduce.matches ? disarm() : arm()), { signal });
  const unsubDraw = draw.on('change', render);
  addEventListener(
    'resize',
    () => {
      if (stopScroll) render(draw.get());
    },
    { signal },
  );
  onPageCleanup(() => {
    unsubDraw();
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
