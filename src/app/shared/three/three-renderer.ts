import {
  type Material,
  type Object3D,
  type BufferGeometry,
  type LightShadow,
  type Texture,
  WebGLRenderer
} from 'three';
import type { ThreeViewport } from './three-scene-host';

interface Disposable {
  dispose(): void;
}

export function createTransparentRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

export function resizeRenderer(renderer: WebGLRenderer, { width, height, pixelRatio }: ThreeViewport) {
  if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
}

export function disposeRenderer(renderer: WebGLRenderer) {
  renderer.dispose();
  renderer.forceContextLoss();
}

export function createThreeResources() {
  const resources = new Set<Disposable>();
  const own = <T extends Disposable>(resource: T): T => {
    resources.add(resource);
    return resource;
  };

  const trackTree = (root: Object3D) => {
    root.traverse(object => {
      const { geometry, material, shadow } = object as Object3D & {
        geometry?: BufferGeometry;
        material?: Material | Material[];
        shadow?: LightShadow;
      };
      if (geometry) own(geometry);
      if (shadow) own(shadow);
      if (!material) return;
      for (const entry of Array.isArray(material) ? material : [material]) {
        for (const value of Object.values(entry) as unknown[]) {
          if ((value as Texture | null)?.isTexture) own(value as Texture);
        }
        own(entry);
      }
    });
  };

  const dispose = () => {
    for (const resource of resources) resource.dispose();
    resources.clear();
  };

  return { own, trackTree, dispose };
}
