import { describe, it, expect, vi, afterEach } from 'vitest';

import { setupParallax } from './parallax.animation';

describe('setupParallax', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not read getBoundingClientRect synchronously during setup and cleans up willChange', () => {
    const container = document.createElement('section');
    const layer = document.createElement('div');
    layer.style.willChange = 'opacity';
    const rectSpy = vi.spyOn(container, 'getBoundingClientRect');

    const cleanup = setupParallax(container, [{ element: layer, depth: 10 }]);

    expect(rectSpy).not.toHaveBeenCalled();
    expect(layer.style.willChange).toBe('transform');

    cleanup();
    expect(layer.style.willChange).toBe('opacity');
  });

  it('returns no-op cleanup when layers are empty', () => {
    const container = document.createElement('section');
    const rectSpy = vi.spyOn(container, 'getBoundingClientRect');

    const cleanup = setupParallax(container, []);

    expect(rectSpy).not.toHaveBeenCalled();
    expect(() => cleanup()).not.toThrow();
  });
});
