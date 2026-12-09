import { animate, motionValue } from 'motion';

export type DeckMode = 'spread' | 'card';
export type TurnDir = 1 | -1;

/**
 * Position mapping between the two decks (see LivreOr.astro): spread k
 * (turned sheets) shows cards 2k-1/2k, so crossing decks is arithmetic.
 */
export function toCardIndex(k: number, total: number, lastCard: number): number {
  if (k === 0) return 0;
  if (k === total) return lastCard;
  return 2 * k;
}

export function toSpreadIndex(j: number, total: number, lastCard: number): number {
  if (j === 0) return 0;
  if (j === lastCard) return total;
  return Math.ceil(j / 2);
}

export function canTurn(
  mode: DeckMode,
  k: number,
  j: number,
  total: number,
  lastCard: number,
  dir: TurnDir,
): boolean {
  return mode === 'spread' ? (dir === 1 ? k < total : k > 0) : dir === 1 ? j < lastCard : j > 0;
}

/**
 * Wires one `[data-livreor]` book: rigid-flip spreads on landscape, a card
 * deck on portrait. Rotation + shading derive from a single fold-progress
 * motion value, so drags scrub the identical animation buttons play.
 */
export function initLivreOr(root: HTMLElement): void {
  const bookEl = root.querySelector('[data-book]');
  const sheets = [...root.querySelectorAll('[data-sheet]')];
  const cards = [...root.querySelectorAll('[data-card]')];
  const count = root.querySelector('[data-book-count]');
  if (!(bookEl instanceof HTMLElement) || sheets.length === 0) return;

  const total = sheets.length; // max sheets turned (closed back)
  const lastCard = cards.length - 1;
  const mq = window.matchMedia('(max-width: 47.9375rem)');
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // k = turned sheets (spread mode), j = top card (card mode).
  let k = 0;
  let j = 0;
  let flying: { kind: 'sheet' | 'card'; index: number; dir: TurnDir } | null = null;
  // Self-play: the closed book opens itself and ambles back and forth
  // through the pages. Any direct manipulation (nav buttons, drag
  // start, arrow keys) pauses it; leave the book alone for
  // AUTO_IDLE_RESUME and it resumes where it rests. Hover peeks and
  // hidden tabs only pause it without handing it back early. Never
  // runs under reduced motion. Scheduling happens in finalize, so the
  // next turn always waits for the current one to land.
  let auto = !reduceMotion();
  let held = false;
  let autoDir: TurnDir = 1;
  let autoTimer: number | null = null;
  let idleTimer: number | null = null;
  const AUTO_FIRST_DELAY = 1400;
  const AUTO_PAUSE = 2800;
  // No touch for this long hands the book back to self-play.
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
  // Called by every direct-manipulation entry point before it acts.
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
    if (!auto || held) return;
    if (reduceMotion()) {
      auto = false;
      return;
    }
    autoTimer = window.setTimeout(autoStep, ms);
  };
  const autoStep = () => {
    autoTimer = null;
    if (!auto || held || flying) return;
    if (reduceMotion()) {
      auto = false;
      return;
    }
    if (!canTurnHere(autoDir)) autoDir = autoDir === 1 ? -1 : 1;
    if (!canTurnHere(autoDir)) return;
    turn(autoDir);
  };
  // Forward turns reveal a resting page underneath (next sheet/card):
  // it gets a progress-driven cast shade so depth grows gradually
  // instead of popping in at landing. Backward middle turns shade the
  // covered page instead; backward cover flights shade nothing (the
  // flyer itself is the revealed page).
  let receiving: HTMLElement | null = null;
  // True when the receiver is the page being covered (destination stack)
  // rather than the page being revealed. Covered shade ramps
  // monotonically with p (hidden under the flyer at p = 1, so clearing
  // it is invisible); revealed shade humps like the flyer.
  let receivingCovered = false;
  // Spread forward turns also reveal the next right page as the flyer
  // lifts: it gets a progressive inner-shade hump (0 at both ends, so
  // clearing it at landing is invisible) instead of popping to rest.
  let revealed: HTMLElement | null = null;
  // True for flights touching a closed cover (spread open/close, portrait
  // first/last card). The cover's outer shadow interpolates between its
  // resting values at both ends (see coverStartA/coverEndA) while the
  // frame stays fully out, so nothing rims the void half.
  let coverFlight = false;
  // True when a cover flight lands closed. Landing open hands the shadow
  // over during the turn; landing closed already matches rest.
  let coverClosing = false;
  // Rest outer alpha of the flying cover at flight start/end (spread).
  // Both covers rest with an outer shadow; open air has none. The flight
  // linearly interpolates between the two rest values, so the shadow
  // grows or yields progressively and both ends meet rest exactly.
  let coverStartA = 0;
  let coverEndA = 0;
  let peek: { kind: 'sheet' | 'card'; index: number; dir: TurnDir } | null = null;
  let controls: { stop: () => void } | null = null;
  // Fold progress in px, driven by motion (drag gesture or turn animation).
  // Rotation + shading derive from it every frame, so shading can never
  // freeze mid-turn: at rest progress is 0 and all shade is 0.
  const mv = motionValue(0);
  let span = 1;

  const mode = (): DeckMode => (mq.matches ? 'card' : 'spread');
  const canTurnHere = (dir: TurnDir): boolean => canTurn(mode(), k, j, total, lastCard, dir);
  const measure = () => {
    span =
      mode() === 'spread' ? Math.max(1, bookEl.clientWidth / 2) : Math.max(1, bookEl.clientWidth);
  };

  // Screen-reader announcer mirrors the visible folio: one number per
  // testimonial (photo + text), covers announced as covers.
  const renderCount = () => {
    if (!count) return;
    const nT = sheets.length - 1;
    if (mode() === 'spread') {
      if (k === 0 || k === total) count.textContent = 'Couverture';
      else count.textContent = `Page ${k} / ${nT}`;
    } else {
      if (j === 0 || j === lastCard) count.textContent = 'Couverture';
      else count.textContent = `Page ${Math.ceil(j / 2)} / ${nT}`;
    }
  };

  // Marks the currently visible quote page as written so its words
  // animate in (see .livreor-w). Called after every rest state: initial
  // paint, turn end, deck switch, reduced-motion jump. Adding twice is a
  // no-op, so animations never replay — hidden pages simply wait until
  // a turn reveals them.
  const writeVisible = () => {
    let page: Element | null = null;
    if (mode() === 'spread') {
      if (k < sheets.length) page = sheets[k];
    } else if (j <= lastCard) {
      page = cards[j];
    }
    page?.querySelector('.livreor-quote')?.classList.add('is-written');
  };

  const layout = () => {
    const closed = mode() === 'spread' ? k === 0 || k === total : j === 0 || j === lastCard;
    bookEl.classList.toggle('is-closed', closed);
    // Which cover is shut (spread only). The resting cover shadows key
    // off these — never off is-closed alone — so a turned-away cover
    // can't paint its shadow under the flyer: some engines rasterize
    // backface-culled faces' shadows, doubling the edge in Firefox
    // while Chromium stays clean.
    bookEl.classList.toggle('is-shut-front', mode() === 'spread' && k === 0);
    bookEl.classList.toggle('is-shut-back', mode() === 'spread' && k === total);
    // is-closed only hooks the cover-only resting shadows. The block
    // frame drops out only for opening/closing spread turns (see
    // is-airborne) where a void half would otherwise be rimmed. All
    // other flights keep the frame but dip it progressively (see
    // renderFlight) so it can never stack dark with the flying shadow.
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
      // Folios live on front (quote) faces: only the resting right page
      // shows its number. Turned sheets face away (their folio would
      // mirror through in some engines) and stacked sheets sit occluded
      // underneath — hide both, deterministically, instead of trusting
      // the compositor's backface culling of layered children.
      el.querySelectorAll('.livreor-folio').forEach((f) => {
        (f as HTMLElement).style.display = i === k ? '' : 'none';
      });
    }
    for (let i = 0; i < cards.length; i++) {
      const el = cards[i] as HTMLElement;
      el.style.transform = 'rotateY(0deg)';
      el.style.display = i < j ? 'none' : 'block';
      el.style.zIndex = String(cards.length - i);
      el.classList.remove('is-flying');
      el.style.boxShadow = '';
      el.querySelectorAll('[data-shade]').forEach((s) => {
        (s as HTMLElement).style.opacity = '0';
      });
    }
  };

  // Sets shade overlays, skipping empty photo slots: an ownerless photo
  // must stay pristine cream whether it rests, turns, or is revealed.
  const setShade = (root: Element, v: string, skipEmpty: boolean) => {
    root.querySelectorAll('[data-shade]').forEach((s) => {
      const se = s as HTMLElement;
      if (
        skipEmpty &&
        se.closest('.livreor-face, .livreor-card')?.querySelector('.livreor-photo-empty')
      )
        return;
      se.style.opacity = v;
    });
  };

  // Animates the flyer's own spine insets face by face, so the resting
  // inset is never switched binary: the face turning away fades from its
  // resting inset as it goes edge-on (hidden past mid-turn), while the
  // revealed face — invisible while backface-hidden — grows into the
  // resting inset as it lands. Both curves meet rest exactly at the ends.
  const paintSpreadFlyer = (el: HTMLElement, p: number, dir: TurnDir) => {
    const gone = Math.min(1, Math.max(0, p * 2));
    const here = Math.min(1, Math.max(0, (p - 0.5) * 2));
    const front = el.querySelector('.livreor-front') as HTMLElement | null;
    const back = el.querySelector('.livreor-back') as HTMLElement | null;
    const inset = (side: string, a: number) =>
      `inset ${side} 0 30px -7px rgb(36 32 29 / ${String(a)})`;
    if (dir === 1) {
      if (front) front.style.boxShadow = inset('7px', 0.4 * (1 - gone));
      if (back) back.style.boxShadow = inset('-7px', 0.4 * here);
    } else {
      if (back) back.style.boxShadow = inset('-7px', 0.4 * (1 - gone));
      if (front) front.style.boxShadow = inset('7px', 0.4 * here);
    }
  };

  // Paint the flying sheet/card from fold progress p in [0, 1]. Called on
  // every motion value change (turn animation, release settle) and on
  // every pointer move during a drag — one render path for both, so the
  // drag scrubs the identical animation the buttons play.
  // Middle flights carry no outer shadow on the flyer itself; instead the
  // block frame dips progressively, the covered page ramps monotonically,
  // and the revealed right page humps — every curve meets rest at the
  // ends, so nothing pops. Cover flights interpolate the cover's own
  // outer shadow between its resting values at both ends (see
  // coverStartA/coverEndA). Sheet flyers animate their own spine insets
  // face by face (see paintSpreadFlyer) instead of an overlay — the
  // revealed face grows into its resting inset as it lands. Card flyers
  // have no inset, so they keep the overlay hump when they are the
  // revealed page.
  // Cover shadow breathing: the offset/blur tighten as the cover goes
  // edge-on (a thin edge casts a thin shadow) and relax back toward the
  // ends. The offset is always local +x (fore-edge): the sheet itself is
  // rotated 180° when landed left, so local +x lands on the world-left
  // outer edge — the resting face-level -18px mirrored to sheet level.
  // Flights landing open hand the shadow over *during* the turn:
  // the cover yields linearly across the whole flight while the frame
  // returns only once the landing half is covered (p > 0.7), so nothing
  // rims the void early. Flights landing closed ramp the cover's shadow
  // up from zero to the resting value for the same reason in reverse.
  const coverEdge = (p: number) => Math.abs(Math.cos(Math.PI * p));
  const coverSheetShadow = (p: number, alpha: number) => {
    const e = coverEdge(p);
    const off = Math.round(18 * e);
    const blur = Math.round(14 + 12 * e);
    return `${off}px 0 ${blur}px 0 rgb(36 32 29 / ${String(alpha)})`;
  };
  const coverCardShadow = (p: number, alpha: number) => {
    const blur = Math.round(12 + 8 * coverEdge(p));
    return `0 0 ${blur}px 0 rgb(36 32 29 / ${String(alpha)})`;
  };
  // Frame comeback for flights landing open: 0 until the landing half
  // is covered, then linear to the resting frame at p = 1.
  const frameReturn = (p: number) => (p < 0.7 ? 0 : 0.5 * ((p - 0.7) / 0.3));

  const renderFlight = (p01: number) => {
    if (!flying) return;
    const p = Math.min(1, Math.max(0, p01));
    const s = Math.sin(Math.PI * p);
    const els = flying.kind === 'sheet' ? sheets : cards;
    const el = els[flying.index] as HTMLElement;
    el.style.transform = `rotateY(${flying.dir === 1 ? -180 * p : -180 * (1 - p)}deg)`;
    if (flying.kind === 'sheet') {
      paintSpreadFlyer(el, p, flying.dir);
      // The folio rides its front face: visible while the face points at
      // the viewer (first half forward, second half backward), cut
      // exactly at edge-on. Compositor backface culling can't be trusted
      // for the layered folio — without this it mirrors through the
      // whole second half in some engines. Drag scrubs re-drive this
      // every frame, so scrubbing back and forth stays correct.
      const faceToward = flying.dir === 1 ? p < 0.5 : p > 0.5;
      el.querySelectorAll('.livreor-folio').forEach((f) => {
        (f as HTMLElement).style.display = faceToward ? '' : 'none';
      });
      if (coverFlight) {
        // Endpoint-driven alpha: linear handoff between the two resting
        // values, so the shadow grows or yields progressively and both
        // ends meet rest exactly — never a swap, never a swell.
        const a = coverStartA + (coverEndA - coverStartA) * p;
        el.style.boxShadow = coverSheetShadow(p, a);
        if (!coverClosing) {
          bookEl.style.boxShadow = `0 0 20px 0 rgb(36 32 29 / ${String(frameReturn(p))})`;
        }
      } else {
        el.style.boxShadow = '0 0 22px 8px rgb(36 32 29 / 0)';
      }
    } else if (coverFlight && !coverClosing) {
      el.style.boxShadow = coverCardShadow(p, 0.5 * (1 - p));
      bookEl.style.boxShadow = `0 0 20px 0 rgb(36 32 29 / ${String(frameReturn(p))})`;
      setShade(el, flying.dir === -1 ? String(s * 0.65) : '0', true);
    } else if (coverFlight) {
      el.style.boxShadow = coverCardShadow(p, 0.5);
      setShade(el, flying.dir === -1 ? String(s * 0.65) : '0', true);
    } else {
      el.style.boxShadow = '0 0 22px 8px rgb(36 32 29 / 0)';
      setShade(el, flying.dir === -1 ? String(s * 0.65) : '0', true);
    }
    if (receiving) {
      setShade(receiving, receivingCovered ? String(p * 0.5) : String(s * 0.45), true);
    }
    if (revealed) {
      setShade(revealed, String(s * 0.45), true);
    }
    if (!coverFlight) {
      bookEl.style.boxShadow = `0 0 20px 0 rgb(36 32 29 / ${String(0.5 * (1 - 0.7 * s))})`;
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
    scrubbing = false;
    layout();
    // Cover flights touch a closed cover (spread open/close, portrait
    // first/last card): the cover's outer shadow interpolates between
    // its resting values (see coverStartA/coverEndA) while the frame
    // stays fully out so no shadow rims the empty half. All other
    // flights dip the frame progressively instead.
    const spread = mode() === 'spread';
    const destClosed = spread && ((dir === 1 && k === total - 1) || (dir === -1 && k === 1));
    const fromClosed = spread && bookEl.classList.contains('is-closed');
    coverFlight = false;
    coverClosing = false;
    coverStartA = 0;
    coverEndA = 0;
    if (spread) {
      coverFlight = fromClosed || destClosed;
      coverClosing = destClosed;
    } else {
      const leaving = j === 0 || j === lastCard;
      const landing = j + dir === 0 || j + dir === lastCard;
      coverFlight = leaving || landing;
      coverClosing = landing;
    }
    if (coverFlight) bookEl.classList.add('is-airborne');
    measure();
    mv.set(0);
    // The animated shadow lives on the covered page (destination stack):
    // spread forward lands on the left top, spread backward re-covers
    // the right top, card backward re-covers the current top. Spread
    // opening (k = 0 forward) covers nothing, and portrait cover flights
    // carry the shadow on the card itself — no receiver either way.
    receiving = null;
    receivingCovered = false;
    revealed = null;
    if (mode() === 'spread') {
      flying = { kind: 'sheet', index: dir === 1 ? k : k - 1, dir };
      // Cover flights land on the cover itself: no covered-page overlay,
      // or its shaded sliver stays visible past the landing fore-edge
      // while the cover is still foreshortened and reads as a second
      // shadow. The revealed page keeps its progressive hump.
      // Endpoint alphas follow the resting covers (both rest with an outer
      // shadow now): the flight linearly interpolates between them.
      if (coverFlight) {
        coverStartA = fromClosed ? 0.6 : 0;
        coverEndA = coverClosing ? 0.6 : 0;
      } else {
        const covered = dir === 1 ? k - 1 : k;
        if (covered >= 0 && covered < sheets.length) {
          receiving = sheets[covered] as HTMLElement;
          receivingCovered = true;
        }
      }
      if (dir === 1 && k + 1 < sheets.length) {
        revealed = sheets[k + 1] as HTMLElement;
        // The landing right page uncovers progressively as the flyer
        // lifts — its text is there from the first frame, so its folio
        // must be too. layout() hid it at rest; switch it back on for
        // the flight (finalize re-hides whatever shouldn't show).
        revealed.querySelectorAll('.livreor-folio').forEach((f) => {
          (f as HTMLElement).style.display = '';
        });
      }
    } else {
      flying = { kind: 'card', index: dir === 1 ? j : j - 1, dir };
      if (!coverFlight) {
        if (dir === -1) {
          receiving = cards[j] as HTMLElement;
          receivingCovered = true;
        } else if (j + 1 < cards.length) {
          receiving = cards[j + 1] as HTMLElement;
        }
      }
      if (dir === -1) {
        // The returning card rests hidden; stage it at full fold first.
        const el = cards[flying.index] as HTMLElement;
        el.style.display = 'block';
        el.style.transform = 'rotateY(-180deg)';
      }
    }
    const el = (flying.kind === 'sheet' ? sheets : cards)[flying.index] as HTMLElement;
    el.style.zIndex = '1000';
    el.classList.add('is-flying');
    // Paint the resting state into every inline style from p = 0, so no
    // class-level value ever flashes in binary mid-flight.
    renderFlight(0);
  };

  const finalize = (commit: boolean) => {
    if (!flying) return;
    const f = flying;
    flying = null;
    receiving = null;
    receivingCovered = false;
    revealed = null;
    coverFlight = false;
    coverClosing = false;
    controls = null;
    if (commit) {
      if (f.kind === 'sheet') k += f.dir;
      else j += f.dir;
    }
    mv.set(0);
    layout();
    renderCount();
    writeVisible();
    // Self-play continues only after auto-initiated turns land; every
    // direct-manipulation path clears `auto` before it can get here.
    if (commit && auto) scheduleAuto(AUTO_PAUSE);
  };

  const turn = (dir: TurnDir) => {
    if (flying) finalize(true);
    if (!canTurnHere(dir)) return;
    if (reduceMotion()) {
      if (mode() === 'spread') k += dir;
      else j += dir;
      layout();
      renderCount();
      writeVisible();
      return;
    }
    startFlight(dir);
    const c = animate(mv, dir * span, { duration: 1.05, ease: 'easeInOut' });
    controls = c;
    c.then(
      () => {
        if (controls === c) finalize(true);
      },
      () => {},
    );
  };

  // Direct manipulation: pointer position maps straight onto fold
  // progress, through the exact same render path as the button turn —
  // so a drag scrubs the identical animation. Motion still owns every
  // animated transition (button turns, release settle, peek).
  let activePointer: number | null = null;
  let startX = 0;
  let samples: Array<{ t: number; x: number }> = [];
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
    samples = [{ t: performance.now(), x: event.clientX }];
    try {
      bookEl.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture unavailable */
    }
    bookEl.classList.add('is-grabbing');
  });
  bookEl.addEventListener('pointermove', (event) => {
    if (event.pointerId !== activePointer) return;
    const now = performance.now();
    samples.push({ t: now, x: event.clientX });
    while (samples.length > 2 && now - samples[0].t > 120) samples.shift();
    const dx = event.clientX - startX;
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

  // Hover peel: the fore-edge chases the cursor — deeper into the edge
  // zone, stronger the lift. A smoothing loop eases toward the cursor
  // target every frame, so entering from outside the book eases in
  // instead of snapping, and leaving eases back out. Any real gesture
  // or turn clears it and layout() restores the resting state.
  let peekV = 0;
  let scrubTarget = 0;
  let scrubbing = false;
  const applyPeek = (v: number) => {
    peekV = v;
    if (!peek) return;
    const el = (peek.kind === 'sheet' ? sheets : cards)[peek.index] as HTMLElement;
    el.style.transform = `rotateY(${peek.dir === 1 ? -28 * v : -180 + 28 * v}deg)`;
    setShade(el, String(v * 0.35), true);
  };
  const scrubTick = () => {
    if (!peek) {
      scrubbing = false;
      return;
    }
    // Slew-rate limited: constant-speed chase, so entry from outside
    // eases in over ~200ms instead of jumping, and tracking never snaps.
    const step = Math.max(-0.05, Math.min(0.05, scrubTarget - peekV));
    const nv = peekV + step;
    if (Math.abs(nv - scrubTarget) < 0.004) {
      applyPeek(scrubTarget);
      if (scrubTarget === 0) {
        peek = null;
        layout();
      }
      scrubbing = false;
      return;
    }
    applyPeek(nv);
    requestAnimationFrame(scrubTick);
  };
  const scrubTo = (t: number) => {
    scrubTarget = t;
    if (!scrubbing) {
      scrubbing = true;
      requestAnimationFrame(scrubTick);
    }
  };
  const clearPeek = (instant: boolean) => {
    if (!peek && !scrubbing) return;
    if (instant) {
      peek = null;
      scrubbing = false;
      layout();
      return;
    }
    scrubTo(0);
  };
  bookEl.addEventListener('mousemove', (event) => {
    // No hover peel on a closed book: the resting cover must sit still —
    // its lift reads as a second shadow layer appearing out of nowhere.
    if (flying || reduceMotion() || bookEl.classList.contains('is-closed')) return;
    const rect = bookEl.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const want = (x > 0.75 ? 1 : x < 0.25 ? -1 : 0) as 0 | TurnDir;
    if (!want || !canTurnHere(want)) {
      clearPeek(false);
      return;
    }
    const kind = (mode() === 'spread' ? 'sheet' : 'card') as 'sheet' | 'card';
    if (!peek || peek.dir !== want || peek.kind !== kind) {
      clearPeek(true);
      peek = {
        kind,
        index: want === 1 ? (kind === 'sheet' ? k : j) : kind === 'sheet' ? k - 1 : j - 1,
        dir: want,
      };
      const el = (kind === 'sheet' ? sheets : cards)[peek.index] as HTMLElement;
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
  document.addEventListener('visibilitychange', () => {
    // Hidden tabs only pause the loop and freeze the idle countdown:
    // the flags survive, the timers do not. Returning to the tab counts
    // as activity — a held book restarts its countdown, a free one
    // resumes the amble instead of jumping.
    if (document.hidden) {
      clearAutoTimer();
      clearIdleTimer();
    } else if (held) {
      clearIdleTimer();
      idleTimer = window.setTimeout(resumeAuto, AUTO_IDLE_RESUME);
    } else if (auto && autoTimer === null && !flying) scheduleAuto(AUTO_PAUSE);
  });

  mq.addEventListener('change', () => {
    if (flying) finalize(false);
    // Carry position across decks: spread k shows cards 2k-1/2k.
    if (mode() === 'card') j = toCardIndex(k, total, lastCard);
    else k = toSpreadIndex(j, total, lastCard);
    layout();
    renderCount();
    writeVisible();
  });

  layout();
  renderCount();
  writeVisible();
  // The book opens itself shortly after load; every later turn chains
  // off landings via finalize. Direct manipulation stops it for good.
  scheduleAuto(AUTO_FIRST_DELAY);
}

/** Finds every book on the page and wires it. Call once per page load. */
export function initAllLivreOr(): void {
  document.documentElement.classList.add('js');
  for (const root of document.querySelectorAll('[data-livreor]')) {
    if (root instanceof HTMLElement) initLivreOr(root);
  }
}
