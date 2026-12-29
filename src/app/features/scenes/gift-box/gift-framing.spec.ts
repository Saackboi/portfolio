import { describe, expect, it } from 'vitest';
import { giftFlightFrame, planGiftOpening } from './gift-framing';

describe('GiftBox flight', () => {
  it.each([
    { width: 1440, height: 900, widget: 220 },
    { width: 412, height: 839, widget: 132 }
  ])('grows from the widget to the viewport center at $width × $height', ({ width, height, widget }) => {
    const anchor = { left: 4, top: height - widget + 32, width: widget, height: widget };
    const plan = planGiftOpening({ width, height }, anchor, 360, 1.2, 2);
    const start = giftFlightFrame(plan, 0);
    const middle = giftFlightFrame(plan, 0.5);
    const end = giftFlightFrame(plan, 1);

    expect(start).toEqual(plan.from);
    expect(start.x + start.size / 2).toBeCloseTo(anchor.left + widget / 2);
    expect(middle.size).toBeGreaterThan(start.size);
    expect(middle.size).toBeLessThan(end.size);
    expect(end.x + end.size / 2).toBeCloseTo(width / 2);
    expect(end.y + end.size / 2).toBeCloseTo(height / 2);
    expect(end.size).toBeLessThanOrEqual(Math.min(width, height));
  });
});
