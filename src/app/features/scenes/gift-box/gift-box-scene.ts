import { Scene } from 'three';
import {
  createThreeResources, createTransparentRenderer, disposeRenderer, resizeRenderer
} from '../../../shared/three/three-renderer';
import type { ThreeScene, ThreeViewport } from '../../../shared/three/three-scene-host';
import { planGiftOpening } from './gift-framing';
import { createGiftScene, type GiftSceneAppearance } from './gift-scene';
import { createOpening, OPEN_END, TIMES } from './opening';

export type GiftPhase = 'closed' | 'opening' | 'open';

interface GiftBoxSceneOptions extends GiftSceneAppearance {
  anchor: HTMLElement;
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

export function createGiftBoxScene(canvas: HTMLCanvasElement, options: GiftBoxSceneOptions): GiftBoxScene {
  const { anchor, framing, onReady, onPhase } = options;
  const scene = new Scene();
  const resources = createThreeResources();
  const renderer = createTransparentRenderer(canvas);
  const dispose = () => {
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
    let focusOrigin = anchor.getBoundingClientRect();

    const updatePhase = (next: GiftPhase) => {
      phase = next;
      onPhase(next);
    };

    const plan = () => {
      const { size, grow } = framing();
      const from = phase === 'opening' ? focusOrigin : { ...viewport, left: 0, top: 0 };
      return planGiftOpening(viewport, from, size, grow, idleTime);
    };

    const finish = () => {
      canvas.style.opacity = '0';
      updatePhase('open');
    };

    return {
      resize(next) {
        viewport = next;
        if (phase === 'opening') focusOrigin = anchor.getBoundingClientRect();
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
        opening.render(Math.min(openTime, OPEN_END), plan());
        canvas.style.opacity = (1 - smooth((openTime - TIMES.pop - 0.75) / 0.3)).toFixed(3);
        if (openTime < OPEN_END + 0.1) return true;
        finish();
        return false;
      },
      open() {
        if (!ready || phase !== 'closed') return false;
        focusOrigin = anchor.getBoundingClientRect();
        openTime = 0;
        updatePhase('opening');
        return true;
      },
      reset() {
        if (phase === 'closed') return false;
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
