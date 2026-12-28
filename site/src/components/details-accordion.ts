import { pageSignal } from '../lib/page-lifecycle';

const DURATION_MS = 350;

interface AccordionState {
  token: number;
  anim: Animation | null;
  mode: 'open' | 'closed' | 'opening' | 'closing';

  strippedName: string | null;
}

const states = new WeakMap<HTMLDetailsElement, AccordionState>();

function restoreName(el: HTMLDetailsElement, state: AccordionState) {
  if (state.strippedName !== null) {
    el.name = state.strippedName;
    state.strippedName = null;
  }
}

function stripName(el: HTMLDetailsElement, state: AccordionState) {
  if (el.name && state.strippedName === null) {
    state.strippedName = el.name;
    el.removeAttribute('name');
  }
}

function animateHeight(
  el: HTMLDetailsElement,
  wrapper: HTMLElement,
  state: AccordionState,
  from: number,
  to: number,
  fromPad: readonly [string, string],
  toPad: readonly [string, string],
  finish: () => void,
) {
  const token = ++state.token;
  state.anim?.cancel();
  wrapper.style.overflow = 'hidden';

  const anim = wrapper.animate(
    [
      { height: `${from}px`, paddingTop: fromPad[0], paddingBottom: fromPad[1] },
      { height: `${to}px`, paddingTop: toPad[0], paddingBottom: toPad[1] },
    ],
    {
      duration: DURATION_MS,
      easing: 'ease',
      fill: 'both',
    },
  );
  state.anim = anim;
  anim.onfinish = () => {
    if (state.token !== token) return;
    state.anim = null;
    anim.cancel();
    wrapper.style.overflow = '';
    el.classList.remove('is-closing');
    restoreName(el, state);
    finish();
  };
}

const paddingsOf = (wrapper: HTMLElement): [string, string] => {
  const style = getComputedStyle(wrapper);
  return [style.paddingTop, style.paddingBottom];
};

function closeAccordion(el: HTMLDetailsElement, wrapper: HTMLElement, state: AccordionState) {
  const from = wrapper.getBoundingClientRect().height;
  const fromPad = paddingsOf(wrapper);
  state.anim?.cancel();
  state.anim = null;
  el.classList.add('is-closing');
  state.mode = 'closing';
  animateHeight(el, wrapper, state, from, 0, fromPad, ['0px', '0px'], () => {
    el.open = false;
    state.mode = 'closed';
  });
}

function openAccordion(el: HTMLDetailsElement, wrapper: HTMLElement, state: AccordionState) {
  const groupName = state.strippedName ?? el.name;
  const siblings = groupName
    ? Array.from(
        document.querySelectorAll<HTMLDetailsElement>(
          `details[name="${CSS.escape(groupName)}"][data-details-accordion]`,
        ),
      )
    : [];
  stripName(el, state);
  for (const sibling of siblings) {
    if (sibling === el) continue;
    const siblingState = states.get(sibling);
    const siblingWrapper = sibling.querySelector<HTMLElement>(':scope > div');
    if (!siblingState || !siblingWrapper) continue;
    if (siblingState.mode === 'open' || siblingState.mode === 'opening') {
      stripName(sibling, siblingState);
      closeAccordion(sibling, siblingWrapper, siblingState);
    }
  }

  const reversing = state.mode === 'closing';
  const from = reversing ? wrapper.getBoundingClientRect().height : 0;
  const fromPad: [string, string] = reversing ? paddingsOf(wrapper) : ['0px', '0px'];
  state.anim?.cancel();
  state.anim = null;
  el.open = true;
  el.classList.remove('is-closing');
  const to = wrapper.getBoundingClientRect().height;
  const toPad = paddingsOf(wrapper);
  state.mode = 'opening';
  animateHeight(el, wrapper, state, from, to, fromPad, toPad, () => {
    state.mode = 'open';
  });
}

export function initDetailsAccordions() {
  if (typeof CSS === 'undefined') return;
  const cssAnimates =
    CSS.supports('interpolate-size: allow-keywords') &&
    CSS.supports('selector(details::details-content)');
  if (cssAnimates) return;
  const signal = pageSignal();
  for (const el of document.querySelectorAll<HTMLDetailsElement>(
    'details[data-details-accordion]',
  )) {
    if (el.dataset.detailsAccordionBound) continue;
    const summary = el.querySelector(':scope > summary');
    const wrapper = el.querySelector<HTMLElement>(':scope > div');
    if (!summary || !wrapper || typeof wrapper.animate !== 'function') continue;
    el.dataset.detailsAccordionBound = '1';
    const state: AccordionState = {
      token: 0,
      anim: null,
      mode: el.open ? 'open' : 'closed',
      strippedName: null,
    };
    states.set(el, state);
    summary.addEventListener(
      'click',
      (e) => {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        e.preventDefault();
        if (state.mode === 'open' || state.mode === 'opening') closeAccordion(el, wrapper, state);
        else openAccordion(el, wrapper, state);
      },
      { signal },
    );
  }
}
