import { type AnimationPlaybackControls, animate, motionValue } from 'motion';
import { onPageCleanup, pageSignal } from '../lib/page-lifecycle';

export type TurnDir = 1 | -1;

export function canTurn(k: number, total: number, dir: TurnDir): boolean {
  return dir === 1 ? k < total : k > 0;
}

export function halfDirFor(x01: number): TurnDir {
  return x01 > 0.5 ? 1 : -1;
}

function initLivreOr(root: HTMLElement, signal: AbortSignal): void {
  const bookEl = root.querySelector('[data-book]');
  const sheets = [...root.querySelectorAll('[data-sheet]')];
  const glowEl = root.querySelector('.livreor-glow');
  const flightEl = root.querySelector('.livreor-flight') as HTMLElement | null;
  const count = root.querySelector('[data-book-count]');
  if (!(bookEl instanceof HTMLElement) || sheets.length === 0) return;

  const total = sheets.length;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let k = 0;
  let flying: { index: number; dir: TurnDir } | null = null;

  let auto = !reduceMotion();
  let held = false;
  let autoDir: TurnDir = 1;

  let inView = false;
  let seen = false;
  let autoTimer: number | null = null;
  let idleTimer: number | null = null;
  const AUTO_FIRST_DELAY = 2000;

  const AUTO_PAUSE = window.matchMedia('(max-width: 47.9375rem)').matches ? 3500 : 2800;

  const AUTO_IDLE_RESUME = 20000;
  const clearAutoTimer = () => {
    if (autoTimer !== null) {
      window.clearTimeout(autoTimer);
      autoTimer = null;
    }
  };
  const clearIdleTimer = () => {
    if (idleTimer !== null) {
      window.clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const suspendAuto = () => {
    clearAutoTimer();
    clearIdleTimer();
    if (!auto) return;
    if (reduceMotion()) {
      auto = false;
      return;
    }
    held = true;
    idleTimer = window.setTimeout(resumeAuto, AUTO_IDLE_RESUME);
  };
  const resumeAuto = () => {
    idleTimer = null;
    if (!auto || document.hidden) return;
    if (reduceMotion()) {
      auto = false;
      return;
    }
    held = false;
    if (!flying) scheduleAuto(AUTO_PAUSE);
  };
  const scheduleAuto = (ms: number) => {
    clearAutoTimer();
    if (!auto || held || !inView) return;
    if (reduceMotion()) {
      auto = false;
      return;
    }
    autoTimer = window.setTimeout(autoStep, ms);
  };
  const autoStep = () => {
    autoTimer = null;
    if (!auto || held || flying || !inView) return;
    if (reduceMotion()) {
      auto = false;
      return;
    }
    if (!canTurnHere(autoDir)) autoDir = autoDir === 1 ? -1 : 1;
    if (!canTurnHere(autoDir)) return;
    turn(autoDir);
  };

  let receiving: HTMLElement | null = null;

  let receivingCovered = false;

  let revealed: HTMLElement | null = null;

  let revealedLeft: HTMLElement | null = null;

  let coverFlight = false;

  let coverClosing = false;

  let coverGlowSide: 'is-r' | 'is-l' | null = null;
  let peek: { index: number; dir: TurnDir } | null = null;

  const peekMV = motionValue(0);
  let peekControls: AnimationPlaybackControls | null = null;
  let peekTarget = 0;
  let controls: { stop: () => void } | null = null;

  const mv = motionValue(0);
  let span = 1;

  const canTurnHere = (dir: TurnDir): boolean => canTurn(k, total, dir);
  const measure = () => {
    span = Math.max(1, bookEl.clientWidth / 2);
  };

  const renderCount = () => {
    if (!count) return;
    const nT = sheets.length - 1;
    if (k === 0 || k === total) count.textContent = 'Couverture';
    else count.textContent = `Page ${k} / ${nT}`;
  };

  const writeVisible = () => {
    let page: Element | null = null;
    if (k < sheets.length) page = sheets[k];
    page?.querySelector('.livreor-quote')?.classList.add('is-written');
  };

  const layout = () => {
    const closed = k === 0 || k === total;
    bookEl.classList.toggle('is-closed', closed);

    bookEl.classList.toggle('is-shut-front', k === 0);
    bookEl.classList.toggle('is-shut-back', k === total);

    if (glowEl) {
      glowEl.classList.toggle('is-r', k === 0);
      glowEl.classList.toggle('is-l', k === total);
    }

    if (flightEl) {
      flightEl.classList.remove('is-on');
      flightEl.style.boxShadow = '';
      flightEl.style.left = '';
      flightEl.style.width = '';
    }

    bookEl.classList.remove('is-airborne');
    bookEl.style.boxShadow = '';
    for (let i = 0; i < sheets.length; i++) {
      const el = sheets[i] as HTMLElement;
      el.style.transform = `rotateY(${i < k ? -180 : 0}deg)`;
      el.style.zIndex = String(i < k ? i + 1 : total - i + total + 1);
      el.classList.remove('is-flying');
      el.style.boxShadow = '';
      el.querySelectorAll('.livreor-face').forEach((f) => {
        (f as HTMLElement).style.boxShadow = '';
      });
      el.querySelectorAll('[data-shade]').forEach((s) => {
        (s as HTMLElement).style.opacity = '0';
      });

      el.querySelectorAll('.livreor-folio').forEach((f) => {
        (f as HTMLElement).style.display = i === k ? '' : 'none';
      });
    }
  };

  const setShade = (root: Element, v: string, skipEmpty: boolean) => {
    root.querySelectorAll('[data-shade]').forEach((s) => {
      const se = s as HTMLElement;
      if (skipEmpty && se.closest('.livreor-face')?.querySelector('.livreor-photo-empty')) return;
      se.style.opacity = v;
    });
  };

  const insetFor = (face: HTMLElement | null, side: string, a: number) => {
    if (face?.querySelector('.livreor-quote')) {
      const off = side.trimStart().startsWith('-') ? '-5px' : '5px';
      return `inset ${off} 0 12px -4px rgb(36 32 29 / ${String(a)})`;
    }
    return `inset ${side} 0 30px -7px rgb(36 32 29 / ${String(a)})`;
  };
  const paintSpreadFlyer = (el: HTMLElement, p: number, dir: TurnDir) => {
    const gone = Math.min(1, Math.max(0, p * 2));
    const here = Math.min(1, Math.max(0, (p - 0.5) * 2));
    const front = el.querySelector('.livreor-front') as HTMLElement | null;
    const back = el.querySelector('.livreor-back') as HTMLElement | null;
    if (dir === 1) {
      if (front) front.style.boxShadow = insetFor(front, '7px', 0.4 * (1 - gone));
      if (back) back.style.boxShadow = insetFor(back, '-7px', 0.4 * here);
    } else {
      if (back) back.style.boxShadow = insetFor(back, '-7px', 0.4 * (1 - gone));
      if (front) front.style.boxShadow = insetFor(front, '7px', 0.4 * here);
    }
  };

  const coverEdge = (p: number) => Math.abs(Math.cos(Math.PI * p));

  const frameReturn = (p: number) => (p < 0.7 ? 0 : 0.5 * ((p - 0.7) / 0.3));

  const renderFlight = (p01: number) => {
    if (!flying) return;
    const p = Math.min(1, Math.max(0, p01));
    const el = sheets[flying.index] as HTMLElement;
    el.style.transform = `rotateY(${flying.dir === 1 ? -180 * p : -180 * (1 - p)}deg)`;
    paintSpreadFlyer(el, p, flying.dir);

    const faceToward = flying.dir === 1 ? p < 0.5 : p > 0.5;
    el.querySelectorAll('.livreor-folio').forEach((f) => {
      (f as HTMLElement).style.display = faceToward ? '' : 'none';
    });
    if (coverFlight) {
      const q = Math.max(0, 2 * p - 1);
      const half = span;
      const edgeX = half + half * Math.cos(Math.PI * (flying.dir === 1 ? p : 1 - p));
      const spanW = Math.abs(edgeX - half);
      const w = Math.max(14, spanW);

      const side = edgeX >= half ? 1 : -1;
      const edge = coverEdge(p);

      const parkedLeft = flying.dir === 1 ? 0 : half;
      const flyerLeft = Math.min(edgeX, half) - (w - spanW) / 2;

      bookEl.style.boxShadow = 'none';
      if (p < 0.5) {
        if (glowEl && coverGlowSide) {
          glowEl.classList.remove('is-r', 'is-l');
          glowEl.classList.add(coverGlowSide);
        }
        if (!coverClosing) {
          if (flightEl) flightEl.classList.remove('is-on');
        } else {
          if (glowEl) glowEl.classList.remove('is-r', 'is-l');
          if (flightEl) {
            flightEl.style.left = `${Math.round(parkedLeft)}px`;
            flightEl.style.width = `${Math.round(half)}px`;
            flightEl.style.boxShadow = '0 0 20px 0 rgb(36 32 29 / 0.5)';
            flightEl.classList.add('is-on');
          }
        }
      } else if (coverClosing) {
        if (glowEl) glowEl.classList.remove('is-r', 'is-l');
        const a = 0.5 * (1 - q) + 0.6 * q;
        const off = Math.round(18 * side * q * edge);
        const blur = Math.round(20 + 6 * q * edge);
        if (flightEl) {
          flightEl.style.left = `${Math.round(parkedLeft * (1 - q) + flyerLeft * q)}px`;
          flightEl.style.width = `${Math.round(half * (1 - q) + w * q)}px`;
          flightEl.style.boxShadow = `${off}px 0 ${blur}px 0 rgb(36 32 29 / ${String(a)})`;
          flightEl.classList.add('is-on');
        }
      } else {
        if (glowEl) glowEl.classList.remove('is-r', 'is-l');
        if (flightEl) flightEl.classList.remove('is-on');
        if (p > 0.7) {
          bookEl.style.boxShadow = `0 0 20px 0 rgb(36 32 29 / ${String(frameReturn(p))})`;
        }
      }
    } else {
      el.style.boxShadow = '0 0 22px 8px rgb(36 32 29 / 0)';

      if (flightEl) flightEl.classList.remove('is-on');
    }
    if (receiving) {
      const q = Math.max(0, 2 * p - 1);
      setShade(receiving, String(Math.sin(Math.PI * q) * 0.45), false);
      if (receivingCovered) {
        const coveredFace = receiving.querySelector(
          flying.dir === 1 ? '.livreor-back' : '.livreor-front',
        ) as HTMLElement | null;
        if (coveredFace) {
          const side = flying.dir === 1 ? '-7px' : '7px';
          coveredFace.style.boxShadow = insetFor(coveredFace, side, 0.4 * (1 - q));
        }
      }
    }
    if (revealed) {
      setShade(revealed, String(Math.sin(Math.PI * Math.min(1, p * 2)) * 0.45), true);
    }
    if (revealedLeft) {
      setShade(revealedLeft, String(Math.sin(Math.PI * Math.min(1, p * 2)) * 0.45), false);
    }
    if (!coverFlight) {
      const dip = p < 0.5 ? 0 : Math.sin(Math.PI * (2 * p - 1));
      bookEl.style.boxShadow = `0 0 20px 0 rgb(36 32 29 / ${String(0.5 * (1 - 0.7 * dip))})`;
    }
  };
  const paint = () => {
    if (!flying) return;
    const raw = mv.get() / span;
    renderFlight(flying.dir === 1 ? raw : -raw);
  };
  mv.on('change', paint);

  const startFlight = (dir: TurnDir) => {
    controls?.stop();
    peek = null;
    stopPeek();
    layout();

    const destClosed = (dir === 1 && k === total - 1) || (dir === -1 && k === 1);
    const fromClosed = bookEl.classList.contains('is-closed');
    coverFlight = false;
    coverClosing = false;
    coverGlowSide = null;
    coverFlight = fromClosed || destClosed;
    coverClosing = destClosed;
    if (!coverFlight && glowEl) glowEl.classList.remove('is-r', 'is-l');
    if (coverFlight && fromClosed) {
      coverGlowSide = k === 0 ? 'is-r' : 'is-l';
    } else if (glowEl) {
      glowEl.classList.remove('is-r', 'is-l');
    }
    if (coverFlight) bookEl.classList.add('is-airborne');
    measure();
    mv.set(0);

    receiving = null;
    receivingCovered = false;
    revealed = null;
    revealedLeft = null;
    flying = { index: dir === 1 ? k : k - 1, dir };

    if (!coverFlight) {
      const covered = dir === 1 ? k - 1 : k;
      if (covered >= 0 && covered < sheets.length) {
        receiving = sheets[covered] as HTMLElement;
        receivingCovered = true;
      }
    }
    if (dir === 1 && k + 1 < sheets.length) {
      revealed = sheets[k + 1] as HTMLElement;

      revealed.querySelectorAll('.livreor-folio').forEach((f) => {
        (f as HTMLElement).style.display = '';
      });
    }
    if (dir === -1 && !coverFlight && k - 2 >= 0) {
      revealedLeft = sheets[k - 2] as HTMLElement;
    }
    const el = sheets[flying.index] as HTMLElement;
    el.style.zIndex = '1000';
    el.classList.add('is-flying');

    renderFlight(0);
  };

  const finalize = (commit: boolean) => {
    if (!flying) return;
    const f = flying;
    flying = null;
    receiving = null;
    receivingCovered = false;
    revealed = null;
    revealedLeft = null;
    coverFlight = false;
    coverClosing = false;
    coverGlowSide = null;
    controls = null;
    if (commit) {
      k += f.dir;
    }
    mv.set(0);
    layout();
    renderCount();
    writeVisible();

    if (commit && auto) scheduleAuto(AUTO_PAUSE);
  };

  const turn = (dir: TurnDir) => {
    if (flying) finalize(true);
    if (!canTurnHere(dir)) return;
    if (reduceMotion()) {
      k += dir;
      layout();
      renderCount();
      writeVisible();
      return;
    }
    startFlight(dir);
    const c = animate(mv, dir * span, { duration: 2, ease: 'easeInOut' });
    controls = c;
    c.then(
      () => {
        if (controls === c) finalize(true);
      },
      () => {},
    );
  };

  let activePointer: number | null = null;
  let startX = 0;
  let samples: Array<{ t: number; x: number }> = [];

  let suppressClick = false;
  const clearPointer = () => {
    activePointer = null;
    samples = [];
    bookEl.classList.remove('is-grabbing');
  };
  bookEl.addEventListener('pointerdown', (event) => {
    suspendAuto();
    if (activePointer !== null || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (flying) finalize(true);
    measure();
    activePointer = event.pointerId;
    startX = event.clientX;
    suppressClick = false;
    samples = [{ t: performance.now(), x: event.clientX }];
    try {
      bookEl.setPointerCapture(event.pointerId);
    } catch {}
    bookEl.classList.add('is-grabbing');
  });
  bookEl.addEventListener('pointermove', (event) => {
    if (event.pointerId !== activePointer) return;
    const now = performance.now();
    samples.push({ t: now, x: event.clientX });
    while (samples.length > 2 && now - samples[0].t > 120) samples.shift();
    const dx = event.clientX - startX;
    if (Math.abs(dx) >= 10) suppressClick = true;
    if (!flying) {
      if (Math.abs(dx) < 10) return;
      const dir = (dx < 0 ? 1 : -1) as TurnDir;
      if (!canTurnHere(dir)) return;
      startFlight(dir);
    }
    renderFlight(Math.abs(dx) / span);
  });
  const endPointer = (event: PointerEvent, commit: boolean) => {
    if (event.pointerId !== activePointer) return;
    const wasFlying = flying;
    clearPointer();
    if (!wasFlying) return;
    let v = 0;
    if (samples.length > 1) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      v = Math.abs(last.x - first.x) / Math.max(1, last.t - first.t);
    }
    const dir = wasFlying.dir;
    const p = Math.min(1, Math.abs(event.clientX - startX) / span);
    const go = commit && (p > 0.35 || v > 0.55);
    mv.set(p * span * dir);

    if (reduceMotion()) {
      finalize(go);
      return;
    }
    const c = animate(mv, go ? dir * span : 0, {
      type: 'spring',
      duration: go ? 0.8 : 0.5,
      bounce: 0,
    });
    controls = c;
    c.then(
      () => {
        if (controls === c) finalize(go);
      },
      () => {},
    );
  };
  bookEl.addEventListener('pointerup', (event) => endPointer(event, true));
  bookEl.addEventListener('pointercancel', (event) => endPointer(event, false));

  bookEl.addEventListener('click', (event) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (event.button !== 0) return;
    suspendAuto();
    const rect = bookEl.getBoundingClientRect();
    const dir = halfDirFor((event.clientX - rect.left) / rect.width);
    if (!canTurnHere(dir)) return;
    turn(dir);
  });

  const applyPeek = (v: number) => {
    if (!peek) return;
    const el = sheets[peek.index] as HTMLElement;
    el.style.transform = `rotateY(${peek.dir === 1 ? -28 * v : -180 + 28 * v}deg)`;
    setShade(el, String(v * 0.35), true);
  };
  peekMV.on('change', applyPeek);
  const stopPeek = () => {
    peekControls?.stop();
    peekControls = null;
    peekTarget = 0;
    peekMV.set(0);
  };
  const scrubTo = (t: number) => {
    if (t === peekTarget && peekControls) return;
    peekTarget = t;
    const c = animate(peekMV, t, {
      type: 'spring',
      duration: 0.35,
      bounce: 0,
      velocity: peekMV.getVelocity(),
    });
    peekControls = c;
    if (t === 0) {
      c.then(
        () => {
          if (peekControls === c && peek && peekMV.get() === 0) {
            peek = null;
            layout();
          }
        },
        () => {},
      );
    }
  };
  const clearPeek = (instant: boolean) => {
    if (!peek && !peekControls) return;
    if (instant) {
      peek = null;
      stopPeek();
      layout();
      return;
    }
    scrubTo(0);
  };
  bookEl.addEventListener('mousemove', (event) => {
    if (flying || reduceMotion() || bookEl.classList.contains('is-closed')) return;
    const rect = bookEl.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const want = (x > 0.75 ? 1 : x < 0.25 ? -1 : 0) as 0 | TurnDir;
    if (!want || !canTurnHere(want)) {
      clearPeek(false);
      return;
    }
    if (!peek || peek.dir !== want) {
      clearPeek(true);
      peek = {
        index: want === 1 ? k : k - 1,
        dir: want,
      };
      const el = sheets[peek.index] as HTMLElement;
      el.style.zIndex = '1000';
    }
    scrubTo(want === 1 ? (x - 0.75) / 0.25 : (0.25 - x) / 0.25);
  });
  bookEl.addEventListener('mouseleave', () => clearPeek(false));

  for (const btn of root.querySelectorAll('[data-book-nav]')) {
    btn.addEventListener('click', () => {
      suspendAuto();
      turn((btn as HTMLElement).dataset.bookNav === 'prev' ? -1 : 1);
    });
  }
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    suspendAuto();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        clearAutoTimer();
        clearIdleTimer();
      } else if (held) {
        clearIdleTimer();
        idleTimer = window.setTimeout(resumeAuto, AUTO_IDLE_RESUME);
      } else if (auto && autoTimer === null && !flying) scheduleAuto(AUTO_PAUSE);
    },
    { signal },
  );

  layout();
  renderCount();
  writeVisible();

  const io = new IntersectionObserver(
    (entries) => {
      const visible = entries.some((e) => e.isIntersecting);
      if (visible === inView) return;
      inView = visible;
      if (!inView) {
        clearAutoTimer();
        return;
      }
      if (!auto || held || flying || reduceMotion() || document.hidden) return;
      scheduleAuto(seen ? AUTO_PAUSE : AUTO_FIRST_DELAY);
      seen = true;
    },
    { threshold: 0.35 },
  );
  io.observe(root);
  onPageCleanup(() => {
    clearAutoTimer();
    clearIdleTimer();
    io.disconnect();
  });
}

export function initAllLivreOr(): void {
  document.documentElement.classList.add('js');
  const signal = pageSignal();
  for (const root of document.querySelectorAll('[data-livreor]')) {
    if (root instanceof HTMLElement && !root.dataset.livreorBound) {
      root.dataset.livreorBound = '1';
      initLivreOr(root, signal);
    }
  }
}
