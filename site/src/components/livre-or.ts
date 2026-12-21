import { type AnimationPlaybackControls, animate, motionValue } from 'motion';
import { onPageCleanup, pageSignal } from '../lib/page-lifecycle';

export type TurnDir = 1 | -1;

/** Spread bounds: k = turned sheets, total = sheets (closed back). */
export function canTurn(k: number, total: number, dir: TurnDir): boolean {
  return dir === 1 ? k < total : k > 0;
}

/** Click-to-turn mapping: normalized cursor x across the book, right
 * half advances, left half goes back. Pure so the mapping stays
 * unit-tested. */
export function halfDirFor(x01: number): TurnDir {
  return x01 > 0.5 ? 1 : -1;
}

/**
 * Wires one `[data-livreor]` book: double-sided sheets around a center
 * spine on every viewport. Rotation + shading derive from a single
 * fold-progress motion value, so drags scrub the identical animation
 * buttons play.
 */
function initLivreOr(root: HTMLElement, signal: AbortSignal): void {
  const bookEl = root.querySelector('[data-book]');
  const sheets = [...root.querySelectorAll('[data-sheet]')];
  const glowEl = root.querySelector('.livreor-glow');
  const flightEl = root.querySelector('.livreor-flight') as HTMLElement | null;
  const count = root.querySelector('[data-book-count]');
  if (!(bookEl instanceof HTMLElement) || sheets.length === 0) return;

  const total = sheets.length; // max sheets turned (closed back)
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // k = turned sheets.
  let k = 0;
  let flying: { index: number; dir: TurnDir } | null = null;
  // Self-play: once the book scrolls into view it opens itself and
  // ambles back and forth through the pages. Off-screen it never starts
  // and a pending turn is dropped (a running turn always lands). Any
  // direct manipulation (nav buttons, page click, drag start, arrow
  // keys) pauses it; leave the book alone for AUTO_IDLE_RESUME and it
  // resumes where it rests — if it is still on screen. Hover peeks and
  // hidden tabs only pause it without handing it back early. Never
  // runs under reduced motion. Scheduling happens in finalize, so the
  // next turn always waits for the current one to land.
  let auto = !reduceMotion();
  let held = false;
  let autoDir: TurnDir = 1;
  // Viewport gating: the amble only runs while the book is actually
  // seen. `seen` remembers the first entry so the opening waits a beat
  // longer than the steady amble pause.
  let inView = false;
  let seen = false;
  let autoTimer: number | null = null;
  let idleTimer: number | null = null;
  const AUTO_FIRST_DELAY = 2000;
  // Smaller type reads slower: give phone readers a longer pause.
  const AUTO_PAUSE = window.matchMedia('(max-width: 47.9375rem)').matches ? 3500 : 2800;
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
  // The cast shadow follows the turning page. Forward turns: while the
  // flyer lifts off the right half it shades the page it uncovers
  // (revealed, first half only), then hands over at edge-on to the page
  // it settles onto (receiving, second half only) — never a swap, never
  // a swell. Backward middle turns mirror it: the left-stack page under
  // the lifting flyer takes the first half, the re-covered right page
  // the second. Backward cover flights shade nothing (the flyer itself
  // is the revealed page).
  let receiving: HTMLElement | null = null;
  // True when the receiver is the page being covered (destination stack)
  // rather than the page being revealed. Covered shade humps through the
  // second half (hidden under the flyer at p = 1, so clearing it is
  // invisible); revealed shade humps through the first.
  let receivingCovered = false;
  // Spread forward turns also reveal the next right page as the flyer
  // lifts: it takes the flyer's shadow while the sheet is still over it
  // (first-half hump, 0 at both ends, so nothing pops at takeoff or at
  // the mid-turn handover) instead of popping to rest.
  let revealed: HTMLElement | null = null;
  // Backward middle turns lift off the left stack: the page underneath
  // takes the first-half shadow the same way. Cover flights never arm
  // it (see startFlight).
  let revealedLeft: HTMLElement | null = null;
  // True for flights touching a closed cover (open/close). The resting
  // shadow holds through the first half, then hands over to the flight
  // strip, while the frame stays fully out, so nothing rims the void half.
  let coverFlight = false;
  // True when a cover flight lands closed. Opening dissolves the shut
  // glow to open air; closing dissolves the open frame as the cover's
  // shadow grows to the resting glow.
  let coverClosing = false;
  // Which glow half carries the resting closed-cover shadow during a
  // cover flight's frozen first half (is-r front, is-l back, null when
  // the flight starts open). renderFlight re-asserts it while p < 0.5
  // and yields to the flight strip after mid-turn.
  let coverGlowSide: 'is-r' | 'is-l' | null = null;
  let peek: { index: number; dir: TurnDir } | null = null;
  // Hover-peel lift, spring-followed toward the cursor target (see the
  // peek section below); declared here so flights can stop it too.
  const peekMV = motionValue(0);
  let peekControls: AnimationPlaybackControls | null = null;
  let peekTarget = 0;
  let controls: { stop: () => void } | null = null;
  // Fold progress in px, driven by motion (drag gesture or turn animation).
  // Rotation + shading derive from it every frame, so shading can never
  // freeze mid-turn: at rest progress is 0 and all shade is 0.
  const mv = motionValue(0);
  let span = 1;

  const canTurnHere = (dir: TurnDir): boolean => canTurn(k, total, dir);
  const measure = () => {
    span = Math.max(1, bookEl.clientWidth / 2);
  };

  // Screen-reader announcer mirrors the visible folio: one number per
  // testimonial (photo + text), covers announced as covers.
  const renderCount = () => {
    if (!count) return;
    const nT = sheets.length - 1;
    if (k === 0 || k === total) count.textContent = 'Couverture';
    else count.textContent = `Page ${k} / ${nT}`;
  };

  // Marks the currently visible quote page as written so its words
  // animate in (see .livreor-w). Called after every rest state: initial
  // paint, turn end, reduced-motion jump. Adding twice is a
  // no-op, so animations never replay — hidden pages simply wait until
  // a turn reveals them.
  const writeVisible = () => {
    let page: Element | null = null;
    if (k < sheets.length) page = sheets[k];
    page?.querySelector('.livreor-quote')?.classList.add('is-written');
  };

  const layout = () => {
    const closed = k === 0 || k === total;
    bookEl.classList.toggle('is-closed', closed);
    // Which cover is shut. The resting cover shadows key
    // off these — never off is-closed alone — so a turned-away cover
    // can't paint its shadow under the flyer: some engines rasterize
    // backface-culled faces' shadows, doubling the edge in Firefox
    // while Chromium stays clean.
    bookEl.classList.toggle('is-shut-front', k === 0);
    bookEl.classList.toggle('is-shut-back', k === total);
    // Resting closed-cover glow (see .livreor-glow): only the shut
    // cover shows it, on its half. Hidden during flights — the flyer
    // paints its own — and everywhere open.
    if (glowEl) {
      glowEl.classList.toggle('is-r', k === 0);
      glowEl.classList.toggle('is-l', k === total);
    }
    // The flight strip never shows at rest (renderFlight owns it); clear
    // any stale inline paint so the rest rules stand alone.
    if (flightEl) {
      flightEl.classList.remove('is-on');
      flightEl.style.boxShadow = '';
      flightEl.style.left = '';
      flightEl.style.width = '';
    }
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
  };

  // Sets shade overlays, skipping empty photo slots: an ownerless photo
  // must stay pristine cream whether it rests, turns, or is revealed.
  const setShade = (root: Element, v: string, skipEmpty: boolean) => {
    root.querySelectorAll('[data-shade]').forEach((s) => {
      const se = s as HTMLElement;
      if (skipEmpty && se.closest('.livreor-face')?.querySelector('.livreor-photo-empty')) return;
      se.style.opacity = v;
    });
  };

  // Animates the flyer's own spine insets face by face, so the resting
  // inset is never switched binary: the face turning away fades from its
  // resting inset as it goes edge-on (hidden past mid-turn), while the
  // revealed face — invisible while backface-hidden — grows into the
  // resting inset as it lands. Both curves meet rest exactly at the ends.
  // Face inset with the page's own geometry: quote pages wear the tight
  // reliure line, everything else the wide diffuse wash (see global.css).
  // Flight shading must reuse the same geometry or the wide inset
  // flashes back mid-turn and only tightens at landing.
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

  // Paint the flying sheet from fold progress p in [0, 1]. Called on
  // every motion value change (turn animation, release settle) and on
  // every pointer move during a drag — one render path for both, so the
  // drag scrubs the identical animation the buttons play.
  // Middle flights carry no outer shadow on the flyer itself; instead the
  // block frame dips progressively and the cast shadow follows the fold:
  // first half it lies on the page being uncovered, second half on the
  // page being covered — every curve meets rest at the ends, so nothing
  // pops. Cover flights freeze the resting shadow (glow
  // when shut, frame when open) through the first half, then hand over
  // to the flight strip past mid-turn. The flyer animates its own spine insets
  // face by face (see paintSpreadFlyer) instead of an overlay — the
  // revealed face grows into its resting inset as it lands.
  // Cover shadow breathing: the offset/blur tighten as the cover goes
  // edge-on (a thin edge casts a thin shadow) and relax back toward the
  // ends. The offset spills past the strip's outer edge — right side +x,
  // left side -x — mirroring the resting is-r/is-l shadows. Flights
  // landing open hand the shadow over *during* the turn: the cover
  // yields linearly across the whole flight while the frame
  // returns only once the landing half is covered (p > 0.7), so nothing
  // rims the void early. Flights landing closed ramp the cover's shadow
  // up from zero to the resting value for the same reason in reverse.
  const coverEdge = (p: number) => Math.abs(Math.cos(Math.PI * p));
  // Frame comeback for flights landing open: 0 until the landing half
  // is covered, then linear to the resting frame at p = 1.
  const frameReturn = (p: number) => (p < 0.7 ? 0 : 0.5 * ((p - 0.7) / 0.3));

  const renderFlight = (p01: number) => {
    if (!flying) return;
    const p = Math.min(1, Math.max(0, p01));
    const el = sheets[flying.index] as HTMLElement;
    el.style.transform = `rotateY(${flying.dir === 1 ? -180 * p : -180 * (1 - p)}deg)`;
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
      // Cover handoff on half-size carriers only — the whole-book frame
      // stays out for the entire flight, so it can never rim the void
      // half. The resting shadow holds its exact rest look through the
      // first half, then hands over past mid-turn: the shut glow
      // dissolves to open air when opening; when closing, the parked
      // half-strip morphs onto the flyer and grows into the shut glow.
      // One half-size carrier at a time, so no engine ever doubles up.
      const q = Math.max(0, 2 * p - 1);
      const half = span;
      const edgeX = half + half * Math.cos(Math.PI * (flying.dir === 1 ? p : 1 - p));
      const spanW = Math.abs(edgeX - half);
      const w = Math.max(14, spanW);
      // Offset spills past the strip's OUTER edge — right side +x, left
      // side -x — mirroring the resting is-r/is-l shadows exactly at
      // both ends. (The rotated sheet this replaces flips its local +x
      // when landed left; the unrotated strip must pick its sign from
      // where it sits, flipping invisibly at mid-turn where alpha is 0.)
      const side = edgeX >= half ? 1 : -1;
      const edge = coverEdge(p);
      // Resting half when closing from open: the side that stays full
      // while the cover lifts (right when closing front backward, left
      // when closing back forward).
      const parkedLeft = flying.dir === 1 ? 0 : half;
      const flyerLeft = Math.min(edgeX, half) - (w - spanW) / 2;
      // Frame never rims the void: out for the whole cover flight.
      bookEl.style.boxShadow = 'none';
      if (p < 0.5) {
        // Frozen half: resting carrier only, strip parked or glow.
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
        // Closing (landing shut): the parked strip morphs onto the
        // flyer's footprint while its shadow breathes from the open
        // half-frame into the shut cover glow — position, shape and
        // alpha all meet rest exactly at both ends.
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
        // Opening (landing open): the shut glow dissolves to open air;
        // the strip stays off (nothing to hand over to). The frame
        // returns only once the landing half is covered (see
        // frameReturn), so nothing rims the void early.
        if (glowEl) glowEl.classList.remove('is-r', 'is-l');
        if (flightEl) flightEl.classList.remove('is-on');
        if (p > 0.7) {
          bookEl.style.boxShadow = `0 0 20px 0 rgb(36 32 29 / ${String(frameReturn(p))})`;
        }
      }
    } else {
      el.style.boxShadow = '0 0 22px 8px rgb(36 32 29 / 0)';
      // Middle flights carry no outer shadow: keep the strip off.
      if (flightEl) flightEl.classList.remove('is-on');
    }
    if (receiving) {
      // Covered page (about to disappear under the turning sheet):
      // holds its exact rest look through the first half, then takes the
      // settling flyer's shadow (second-half hump, back to 0 at landing
      // — invisible under the landed sheet) while its own spine inset
      // dissolves — and layout() restores rest at finalize before it can
      // ever be seen again. The hump does NOT skip empty photo slots:
      // it is a transient cast shadow (zero at both ends, buried at
      // landing), never a rest-state mark, so ownerless slots stay
      // pristine cream wherever it matters.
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
      // The lifting flyer's shadow on the page it uncovers: full hump
      // through the first half, gone exactly at edge-on where the
      // covered page takes over — the shadow visibly travels with the
      // turning sheet instead of swelling at landing.
      setShade(revealed, String(Math.sin(Math.PI * Math.min(1, p * 2)) * 0.45), true);
    }
    if (revealedLeft) {
      // Backward mirror of the above: the left-stack page under the
      // lifting flyer takes the first-half shadow (its back faces the
      // viewer, so there is no folio to switch). Same transient-shadow
      // reasoning: empty photo slots take the hump, rest stays pristine.
      setShade(revealedLeft, String(Math.sin(Math.PI * Math.min(1, p * 2)) * 0.45), false);
    }
    if (!coverFlight) {
      // The block frame holds its exact rest glow through the first
      // half, then dips and returns within the second half — nothing
      // moves on resting pages until the flyer passes edge-on.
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
    // Cover flights touch a closed cover (open/close): the resting
    // shadow (glow when shut, frame when open) holds through the first
    // half and only then hands over to the flight strip (see
    // renderFlight) — killing it here would drop the resting look the
    // same frame the turn starts. All other flights keep the glow
    // cleared (it is never armed away from closed) and dip the frame
    // progressively instead.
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
      // layout() just re-armed it for the current k; keep it — the
      // frozen first half re-asserts it every frame, and renderFlight
      // yields it only past mid-turn. All synchronous, no paint between.
    } else if (glowEl) {
      glowEl.classList.remove('is-r', 'is-l');
    }
    if (coverFlight) bookEl.classList.add('is-airborne');
    measure();
    mv.set(0);
    // The animated shadow lives on the covered page (destination stack):
    // forward lands on the left top, backward re-covers the right top.
    // Opening (k = 0 forward) covers nothing.
    receiving = null;
    receivingCovered = false;
    revealed = null;
    revealedLeft = null;
    flying = { index: dir === 1 ? k : k - 1, dir };
    // Cover flights land on the cover itself: no covered-page overlay,
    // or its shaded sliver stays visible past the landing fore-edge
    // while the cover is still foreshortened and reads as a second
    // shadow. The revealed page keeps its progressive hump.
    if (!coverFlight) {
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
    if (dir === -1 && !coverFlight && k - 2 >= 0) {
      // Backward middle turns lift off the left stack: the page
      // underneath takes the first-half shadow. Cover flights never arm
      // it — backward cover flights shade nothing by design.
      revealedLeft = sheets[k - 2] as HTMLElement;
    }
    const el = sheets[flying.index] as HTMLElement;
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
    // Self-play continues only after auto-initiated turns land; every
    // direct-manipulation path clears `auto` before it can get here.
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

  // Direct manipulation: pointer position maps straight onto fold
  // progress, through the exact same render path as the button turn —
  // so a drag scrubs the identical animation. Motion still owns every
  // animated transition (button turns, release settle, peek).
  let activePointer: number | null = null;
  let startX = 0;
  let samples: Array<{ t: number; x: number }> = [];
  // A press that travels becomes a drag-scrub and must not also fire the
  // click-to-turn on release; a press that stays put is a page click.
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
    // The scrub itself is direct manipulation (1:1 under the finger,
    // like the walls' drags), but the release settle is a stock
    // animation — under reduced motion it lands instantly, as turn()
    // already does for button-driven turns.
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

  // Click-to-turn: right half advances, left half goes back — the same
  // turn the buttons and arrow keys play. Drags never double-fire: any
  // press that travels suppresses the release click.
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

  // Hover peel: the fore-edge chases the cursor — deeper into the edge
  // zone, stronger the lift. A spring-followed motion value eases toward
  // the cursor target, so entering from outside the book eases in
  // instead of snapping, leaving eases back out, and a retarget
  // mid-chase carries its velocity. Any real gesture or turn clears it
  // and layout() restores the resting state.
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
    },
    { signal },
  );

  layout();
  renderCount();
  writeVisible();
  // The book opens itself shortly after it is first seen; every later
  // turn chains off landings via finalize. The observer fires once on
  // subscribe, so a book already in view at load starts on time.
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

/** Finds every book on the page and wires it. Call once per page load. */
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
