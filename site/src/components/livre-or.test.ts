import { describe, expect, it } from 'vitest';

import { canTurn, toCardIndex, toSpreadIndex } from './livre-or';

// 3 testimonials: 4 sheets (indices 0..3, total = 4 = closed back),
// 8 cards (indices 0..7, lastCard = 7 = back cover).
const TOTAL = 4;
const LAST_CARD = 7;

describe('canTurn', () => {
  it('blocks turning past either cover in spread mode', () => {
    expect(canTurn('spread', 0, 0, TOTAL, LAST_CARD, -1)).toBe(false);
    expect(canTurn('spread', 0, 0, TOTAL, LAST_CARD, 1)).toBe(true);
    expect(canTurn('spread', TOTAL, 0, TOTAL, LAST_CARD, 1)).toBe(false);
    expect(canTurn('spread', TOTAL, 0, TOTAL, LAST_CARD, -1)).toBe(true);
  });

  it('allows both directions mid-book in spread mode', () => {
    expect(canTurn('spread', 2, 0, TOTAL, LAST_CARD, 1)).toBe(true);
    expect(canTurn('spread', 2, 0, TOTAL, LAST_CARD, -1)).toBe(true);
  });

  it('blocks turning past either cover in card mode', () => {
    expect(canTurn('card', 0, 0, TOTAL, LAST_CARD, -1)).toBe(false);
    expect(canTurn('card', 0, 0, TOTAL, LAST_CARD, 1)).toBe(true);
    expect(canTurn('card', 0, LAST_CARD, TOTAL, LAST_CARD, 1)).toBe(false);
    expect(canTurn('card', 0, LAST_CARD, TOTAL, LAST_CARD, -1)).toBe(true);
  });
});

describe('deck index mapping', () => {
  it('pins covers across decks', () => {
    expect(toCardIndex(0, TOTAL, LAST_CARD)).toBe(0);
    expect(toCardIndex(TOTAL, TOTAL, LAST_CARD)).toBe(LAST_CARD);
    expect(toSpreadIndex(0, TOTAL, LAST_CARD)).toBe(0);
    expect(toSpreadIndex(LAST_CARD, TOTAL, LAST_CARD)).toBe(TOTAL);
  });

  it('round-trips every middle spread position', () => {
    for (let k = 1; k < TOTAL; k += 1) {
      expect(toSpreadIndex(toCardIndex(k, TOTAL, LAST_CARD), TOTAL, LAST_CARD)).toBe(k);
    }
  });

  it('maps spread k to the even card of its pair', () => {
    expect(toCardIndex(1, TOTAL, LAST_CARD)).toBe(2);
    expect(toCardIndex(2, TOTAL, LAST_CARD)).toBe(4);
    expect(toCardIndex(3, TOTAL, LAST_CARD)).toBe(6);
  });
});
