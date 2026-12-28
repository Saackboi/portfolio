import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountThreeScene } from './three-scene-host';

describe('mountThreeScene', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('pauses offscreen and while hidden, then disposes a lost context only once', () => {
    let intersect!: IntersectionObserverCallback;
    let request!: FrameRequestCallback;
    const disconnect = vi.fn();
    const observe = vi.fn();
    const reducedMotion = new EventTarget() as MediaQueryList;
    Object.defineProperty(reducedMotion, 'matches', { value: true });
    vi.stubGlobal('matchMedia', () => reducedMotion);
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { intersect = callback; }
      observe = observe;
      disconnect = disconnect;
    });
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      disconnect = vi.fn();
    });
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      request = callback;
      return 42;
    });
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const host = document.createElement('div');
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 150));
    const scene = { resize: vi.fn(), frame: vi.fn().mockReturnValue(true), dispose: vi.fn() };
    const fallback = vi.fn();
    const mounted = mountThreeScene(host, () => scene, fallback);
    const notifyIntersection = (isIntersecting: boolean) => intersect(
      [{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver
    );

    expect(raf).not.toHaveBeenCalled();
    notifyIntersection(true);
    request(200);
    expect(scene.resize).toHaveBeenCalledWith({ width: 200, height: 150, pixelRatio: 1 });
    expect(scene.frame).toHaveBeenCalledWith(0, true);

    notifyIntersection(false);
    expect(cancel).toHaveBeenCalledWith(42);
    notifyIntersection(true);
    request(500);
    expect(scene.frame).toHaveBeenLastCalledWith(0, true);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(cancel).toHaveBeenCalledTimes(2);

    host.querySelector('canvas')?.dispatchEvent(new Event('webglcontextlost'));
    mounted.dispose();
    expect(fallback).toHaveBeenCalledOnce();
    expect(scene.dispose).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(host.querySelector('canvas')).toBeNull();
  });
});
