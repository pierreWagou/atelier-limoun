import { describe, expect, it } from 'vitest';

import { canTurn } from './livre-or';

// 3 testimonials: 4 sheets (indices 0..3, total = 4 = closed back).
const TOTAL = 4;

describe('canTurn', () => {
  it('blocks turning past either cover', () => {
    expect(canTurn(0, TOTAL, -1)).toBe(false);
    expect(canTurn(0, TOTAL, 1)).toBe(true);
    expect(canTurn(TOTAL, TOTAL, 1)).toBe(false);
    expect(canTurn(TOTAL, TOTAL, -1)).toBe(true);
  });

  it('allows both directions mid-book', () => {
    expect(canTurn(2, TOTAL, 1)).toBe(true);
    expect(canTurn(2, TOTAL, -1)).toBe(true);
  });
});
