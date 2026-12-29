import { describe, expect, it } from 'vitest';
import { isGiftBoxVisible } from './gift-box-config';

describe('GiftBox visibility', () => {
  it('defaults to visible across legacy environments and accepts an explicit false', () => {
    expect(isGiftBoxVisible({})).toBe(true);
    expect(isGiftBoxVisible({ features: { other: false } })).toBe(true);
    expect(isGiftBoxVisible({ features: { giftBox: true } })).toBe(true);
    expect(isGiftBoxVisible({ features: { giftBox: false } })).toBe(false);
  });
});
