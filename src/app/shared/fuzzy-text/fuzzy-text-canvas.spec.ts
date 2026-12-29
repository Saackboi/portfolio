import { describe, expect, it, vi } from 'vitest';
import { drawFuzzyFrame } from './fuzzy-text-canvas';

function setup() {
  const image = document.createElement('canvas');
  image.width = 40;
  image.height = 5;
  const drawImage = vi.fn();
  const clearRect = vi.fn();
  const context = { clearRect, drawImage, globalAlpha: 1 };
  const draw = (shift: number, opacity: number) => drawFuzzyFrame(
    context as unknown as CanvasRenderingContext2D, { image, ratio: 2, padding: 8 }, shift, 1, opacity
  );
  return { image, drawImage, clearRect, context, draw };
}

describe('drawFuzzyFrame', () => {
  it('copies the bitmap unchanged when the horizontal shift is zero', () => {
    const { image, drawImage, clearRect, draw } = setup();
    draw(0, 1);
    expect(clearRect).toHaveBeenCalledWith(0, 0, 40, 5);
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(image, 0, 0);
  });

  it('shifts strips horizontally at device resolution and includes the last partial strip', () => {
    const { image, drawImage, context, draw } = setup();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.75);
    try {
      draw(6, 0.5);
      expect(context.globalAlpha).toBe(0.5);
      expect(drawImage.mock.calls).toEqual([
        [image, 0, 0, 40, 2, 6, 0, 40, 2],
        [image, 0, 2, 40, 2, 6, 2, 40, 2],
        [image, 0, 4, 40, 1, 6, 4, 40, 1]
      ]);
    } finally {
      random.mockRestore();
    }
  });
});
