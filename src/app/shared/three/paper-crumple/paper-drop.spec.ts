import { describe, expect, it } from 'vitest';
import { shouldDismissPaperDrop } from './paper-drop';

describe('postcard drag dismissal', () => {
  const desktop = { left: 0, top: 0, width: 1440, height: 900 };
  const paper = { width: 730, height: 480 };
  const center = { x: 720, y: 450 };

  it('keeps the central rectangle and its exact boundary open', () => {
    expect(shouldDismissPaperDrop(center, { x: 146, y: 96 }, desktop, paper)).toBe(false);
    expect(shouldDismissPaperDrop(center, { x: 1200, y: 450 }, desktop, paper)).toBe(false);
    expect(shouldDismissPaperDrop(center, { x: 145, y: 450 }, desktop, paper)).toBe(true);
    expect(shouldDismissPaperDrop(center, { x: 720, y: 805 }, desktop, paper)).toBe(true);
  });

  it('requires a deliberate displacement even when the release is already outside', () => {
    const outside = { x: 100, y: 450 };
    expect(shouldDismissPaperDrop(outside, { x: 64, y: 450 }, desktop, paper)).toBe(false);
    expect(shouldDismissPaperDrop(outside, { x: 60, y: 450 }, desktop, paper)).toBe(true);
  });

  it('uses a viewport-relative inset and the minimum travel on a narrow phone', () => {
    const mobile = { left: 10, top: 20, width: 360, height: 800 };
    const print = { width: 310, height: 206 };
    expect(shouldDismissPaperDrop({ x: 200, y: 420 }, { x: 68, y: 420 }, mobile, print)).toBe(false);
    expect(shouldDismissPaperDrop({ x: 200, y: 420 }, { x: 67, y: 420 }, mobile, print)).toBe(true);
    expect(shouldDismissPaperDrop({ x: 40, y: 420 }, { x: 20, y: 420 }, mobile, print)).toBe(false);
  });
});
