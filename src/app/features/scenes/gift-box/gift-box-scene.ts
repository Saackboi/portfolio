import { Scene } from 'three';
import {
  createThreeResources, createTransparentRenderer, disposeRenderer, resizeRenderer
} from '../../../shared/three/three-renderer';
import type { ThreeScene, ThreeViewport } from '../../../shared/three/three-scene-host';
import { createGiftScene, type GiftSceneAppearance } from './gift-scene';
import { createOpening, OPEN_END, TIMES, type OpeningPlan } from './opening';

export type GiftPhase = 'closed' | 'opening' | 'open';

interface GiftBoxSceneOptions extends GiftSceneAppearance {
  content: HTMLElement;
  framing: () => { size: number; grow: number };
  onReady: () => void;
  onPhase: (phase: GiftPhase) => void;
}

export interface GiftBoxScene extends ThreeScene {
  open(): boolean;
  reset(): boolean;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

function revealScale(value: number) {
  const t = clamp01(value);
  const eased = t ** 3 * (t * (t * 6 - 15) + 10);
  const settle = t > 0.62 ? 0.045 * Math.sin(Math.PI * (t - 0.62) / 0.38) : 0;
  return 0.08 + 0.92 * (eased + settle);
}

export function createGiftBoxScene(canvas: HTMLCanvasElement, options: GiftBoxSceneOptions): GiftBoxScene {
  const { content, framing, onReady, onPhase } = options;
  const scene = new Scene();
  const resources = createThreeResources();
  const renderer = createTransparentRenderer(canvas);
  const clearStyles = () => {
    content.style.removeProperty('opacity');
    content.style.removeProperty('transform');
    content.style.removeProperty('transform-origin');
  };
  const dispose = () => {
    clearStyles();
    try {
      resources.trackTree(scene);
      resources.dispose();
      scene.clear();
      scene.environment = null;
    } finally {
      disposeRenderer(renderer);
    }
  };

  try {
    const gift = createGiftScene(scene, renderer, resources, options);
    const opening = createOpening(gift);
    let phase: GiftPhase = 'closed';
    let ready = false;
    let idleTime = 0;
    let openTime = 0;
    let viewport: ThreeViewport = { width: 1, height: 1, pixelRatio: 1 };

    const updatePhase = (next: GiftPhase) => {
      phase = next;
      onPhase(next);
    };

    const plan = (): OpeningPlan => {
      const { width, height } = viewport;
      const { size, grow } = framing();
      const fromSize = Math.min(Math.max(1, size), width * 0.9, height * 0.9);
      const toSize = Math.min(fromSize * Math.max(1, grow), width, height);
      const centered = (size: number) => ({ x: (width - size) / 2, y: (height - size) / 2, size });
      return { width, height, time: idleTime, from: centered(fromSize), to: centered(toSize) };
    };

    const finish = () => {
      clearStyles();
      canvas.style.opacity = '0';
      updatePhase('open');
    };

    return {
      resize(next) {
        viewport = next;
        resizeRenderer(renderer, next);
      },
      frame(delta, reducedMotion) {
        if (phase === 'open') return false;
        if (phase === 'closed') {
          if (!reducedMotion) idleTime += delta;
          opening.renderIdle(idleTime, plan());
          if (!ready) {
            ready = true;
            onReady();
          }
          return !reducedMotion;
        }
        if (reducedMotion) {
          finish();
          return false;
        }
        openTime += delta;
        const openingPlan = plan();
        opening.render(Math.min(openTime, OPEN_END), openingPlan);
        const reveal = (openTime - TIMES.pop - 0.12) / 0.85;
        const { to } = openingPlan;
        content.style.transformOrigin = `${to.x + to.size / 2}px ${to.y + to.size * 0.46}px`;
        content.style.opacity = smooth(reveal / 0.3).toFixed(3);
        content.style.transform = `scale(${revealScale(reveal).toFixed(4)})`;
        canvas.style.opacity = (1 - smooth((openTime - TIMES.pop - 0.75) / 0.3)).toFixed(3);
        if (openTime < OPEN_END + 0.1) return true;
        finish();
        return false;
      },
      open() {
        if (!ready || phase !== 'closed') return false;
        openTime = 0;
        updatePhase('opening');
        return true;
      },
      reset() {
        if (phase !== 'open') return false;
        opening.reset();
        canvas.style.opacity = '1';
        updatePhase('closed');
        return true;
      },
      dispose
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
