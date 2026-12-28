export interface ThreeViewport {
  width: number;
  height: number;
  pixelRatio: number;
}

export interface ThreeScene {
  resize(viewport: ThreeViewport): void;
  /** Return true to request another frame. A stopped scene can be invalidated. */
  frame(delta: number, reducedMotion: boolean): boolean;
  dispose(): void;
}

export function mountThreeScene<T extends ThreeScene>(
  host: HTMLElement,
  create: (canvas: HTMLCanvasElement) => T,
  onFailure: () => void
) {
  const document = host.ownerDocument;
  const window = document.defaultView!;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let scene: T | undefined;
  let disposed = false;
  let inView = !window.IntersectionObserver;
  let frameId: number | undefined;
  let previousTime: number | undefined;
  let viewport: ThreeViewport | undefined;
  let needsMeasure = true;

  const visible = () => inView && !document.hidden;
  const stop = () => {
    if (frameId !== undefined) window.cancelAnimationFrame(frameId);
    frameId = undefined;
    previousTime = undefined;
  };

  const invalidate = () => {
    if (!disposed && visible() && frameId === undefined) {
      frameId = window.requestAnimationFrame(draw);
    }
  };

  const measure = () => {
    needsMeasure = true;
    invalidate();
  };

  function draw(time: number) {
    frameId = undefined;
    if (!scene || disposed || !visible()) return;
    try {
      if (needsMeasure) {
        const bounds = host.getBoundingClientRect();
        if (!bounds.width || !bounds.height) {
          previousTime = undefined;
          return;
        }
        const next = {
          width: Math.max(1, bounds.width),
          height: Math.max(1, bounds.height),
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2)
        };
        if (viewport?.width !== next.width || viewport.height !== next.height || viewport.pixelRatio !== next.pixelRatio) {
          scene.resize(next);
          viewport = next;
        }
        needsMeasure = false;
      }
      const delta = previousTime === undefined ? 0 : Math.min(0.034, (time - previousTime) / 1000);
      previousTime = time;
      if (scene.frame(delta, motion?.matches ?? false)) invalidate();
      else previousTime = undefined;
    } catch {
      fail();
    }
  }

  const onVisibility = () => (visible() ? measure() : stop());
  const resize = window.ResizeObserver ? new window.ResizeObserver(measure) : undefined;
  const intersection = window.IntersectionObserver
    ? new window.IntersectionObserver(([entry]) => {
        inView = entry?.isIntersecting ?? false;
        onVisibility();
      })
    : undefined;

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    resize?.disconnect();
    intersection?.disconnect();
    window.removeEventListener('resize', measure);
    document.removeEventListener('visibilitychange', onVisibility);
    motion?.removeEventListener('change', invalidate);
    canvas.removeEventListener('webglcontextlost', fail);
    try {
      scene?.dispose();
    } finally {
      canvas.remove();
    }
  }

  function fail() {
    if (disposed) return;
    try {
      dispose();
    } finally {
      onFailure();
    }
  }

  try {
    scene = create(canvas);
    host.append(canvas);
    canvas.addEventListener('webglcontextlost', fail);
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', onVisibility);
    motion?.addEventListener('change', invalidate);
    resize?.observe(host);
    intersection?.observe(host);
    invalidate();
  } catch (error) {
    dispose();
    throw error;
  }

  return { scene, invalidate, measure, dispose };
}
