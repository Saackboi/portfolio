import { describe, expect, it } from 'vitest';
import { CRUMPLE_HOLD_MS, isCrumpleComplete } from './crumple-gesture';

describe('crumple dismissal', () => {
  it('requires both a deliberate hold and displacement after the fold renders', () => {
    expect(isCrumpleComplete(CRUMPLE_HOLD_MS - 1, 80, 500, true)).toBe(false);
    expect(isCrumpleComplete(CRUMPLE_HOLD_MS, 0, 500, true)).toBe(false);
    expect(isCrumpleComplete(CRUMPLE_HOLD_MS, 80, 500, false)).toBe(false);
    expect(isCrumpleComplete(CRUMPLE_HOLD_MS, 70, 500, true)).toBe(true);
  });

  it('uses the 32 pixel minimum for a small card', () => {
    expect(isCrumpleComplete(CRUMPLE_HOLD_MS, 31, 200, true)).toBe(false);
    expect(isCrumpleComplete(CRUMPLE_HOLD_MS, 32, 200, true)).toBe(true);
  });
});
