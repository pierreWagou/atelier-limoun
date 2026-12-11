import { describe, expect, it } from 'vitest';

import { canTurn, halfDirFor } from './livre-or';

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

describe('halfDirFor', () => {
  it('advances on the right half, goes back on the left', () => {
    expect(halfDirFor(0.75)).toBe(1);
    expect(halfDirFor(0.25)).toBe(-1);
  });

  it('treats the spine itself as the left half', () => {
    expect(halfDirFor(0.5)).toBe(-1);
  });
});
