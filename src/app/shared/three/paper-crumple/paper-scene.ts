import {
  BufferAttribute, BufferGeometry, DirectionalLight, DynamicDrawUsage, FrontSide, BackSide,
  Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, Scene, SRGBColorSpace,
  Texture
} from 'three';
import { createThreeResources, createTransparentRenderer, disposeRenderer, resizeRenderer } from '../three-renderer';
import type { ThreeScene, ThreeViewport } from '../three-scene-host';
import { clamp, createPaperMesh, samplePaperFold } from './paper-path';

export interface PaperPoint {
  x: number;
  y: number;
}

export interface PaperScene extends ThreeScene {
  hold(point?: PaperPoint): void;
  drag(point: PaperPoint): void;
  release(instant?: boolean): void;
}

function spring() {
  let value = 0;
  let velocity = 0;
  return (target: number, delta: number, duration: number, instant: boolean) => {
    if (instant) {
      value = target;
      velocity = 0;
      return value;
    }
    const omega = 8 / duration;
    const offset = value - target;
    const term = velocity + omega * offset;
    const decay = Math.exp(-omega * delta);
    value = target + (offset + term * delta) * decay;
    velocity = (velocity - omega * term * delta) * decay;
    if (Math.abs(value - target) < 0.0001 && Math.abs(velocity) < 0.001) {
      value = target;
      velocity = 0;
    }
    return value;
  };
}

export function createPaperScene(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  onReady: () => void,
  onActivity: (active: boolean) => void
): PaperScene {
  const renderer = createTransparentRenderer(canvas);
  const resources = createThreeResources();
  const scene = new Scene();
  const dispose = () => {
    try {
      resources.dispose();
      scene.clear();
    } finally {
      disposeRenderer(renderer);
    }
  };

  try {
    renderer.outputColorSpace = SRGBColorSpace;
    const mesh = createPaperMesh(image.naturalHeight / image.naturalWidth);
    const positions = mesh.rest.slice();
    const geometry = resources.own(new BufferGeometry());
    const points = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', points);
    geometry.setAttribute('uv', new BufferAttribute(mesh.uvs, 2));
    geometry.setIndex(mesh.triangles);
    geometry.computeVertexNormals();

    const texture = resources.own(new Texture(image));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    const front = resources.own(new MeshStandardMaterial({ map: texture, side: FrontSide, roughness: 0.92, alphaTest: 0.04 }));
    const back = resources.own(new MeshStandardMaterial({ map: texture, side: BackSide, color: '#f4f0e8', roughness: 0.92, alphaTest: 0.04 }));
    back.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = diffuse;');
    };
    const sheet = new Group();
    for (const material of [front, back]) {
      const surface = new Mesh(geometry, material);
      surface.frustumCulled = false;
      sheet.add(surface);
    }
    const key = new DirectionalLight('#fff6e6', 2.4);
    key.position.set(-2, 3, 5);
    scene.add(sheet, key, new HemisphereLight('#ffffff', '#aca6b1', 1.6));
    const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    camera.position.z = 1500;

    const fold = spring();
    const moveX = spring();
    const moveY = spring();
    let previousFold = 0;
    let width = 1;
    let height = 1;
    let scale = 1;
    let held = false;
    let ready = false;
    let wasActive = false;
    let immediate = false;
    let grip = 0;
    let pointer: PaperPoint | undefined;

    const nearestPoint = ({ x, y }: PaperPoint) => {
      let shortest = Infinity;
      for (let i = 0; i < mesh.rest.length; i += 3) {
        const distance = (x - mesh.rest[i] * scale) ** 2 + (y - mesh.rest[i + 1] * scale) ** 2;
        if (distance >= shortest) continue;
        shortest = distance;
        grip = i;
      }
    };

    return {
      resize(viewport: ThreeViewport) {
        ({ width, height } = viewport);
        scale = Math.max(1, image.clientWidth);
        sheet.scale.setScalar(scale);
        camera.left = -width / 2;
        camera.right = width / 2;
        camera.top = height / 2;
        camera.bottom = -height / 2;
        camera.updateProjectionMatrix();
        resizeRenderer(renderer, viewport);
      },
      hold(point) {
        held = true;
        pointer = point;
        if (point) nearestPoint(point);
      },
      drag(point) { pointer = point; },
      release(instant = false) {
        held = false;
        pointer = undefined;
        immediate = instant;
      },
      frame(delta, reducedMotion) {
        const jump = reducedMotion || immediate;
        const amount = fold(held ? 0.85 : 0, delta, held ? 0.55 : 0.4, jump);
        if (amount !== previousFold) {
          samplePaperFold(mesh.frames, amount, positions);
          points.needsUpdate = true;
          geometry.computeVertexNormals();
          previousFold = amount;
        }
        const movingGrip = held && pointer && !reducedMotion ? pointer : undefined;
        const limitX = Math.max(0, width / 2 - scale / 4);
        const limitY = Math.max(0, height / 2 - image.clientHeight / 4);
        const targetX = movingGrip ? clamp(movingGrip.x - positions[grip] * scale, -limitX, limitX) : 0;
        const targetY = movingGrip ? clamp(movingGrip.y - positions[grip + 1] * scale, -limitY, limitY) : 0;
        const x = moveX(targetX, delta, 0.42, jump || !!movingGrip);
        const y = moveY(targetY, delta, 0.42, jump || !!movingGrip);
        sheet.position.set(x, y, 0);
        immediate = false;
        renderer.render(scene, camera);
        if (!ready) {
          ready = true;
          onReady();
        }
        const active = held || amount !== 0 || x !== 0 || y !== 0;
        if (active !== wasActive) {
          wasActive = active;
          onActivity(active);
        }
        return amount !== (held ? 0.85 : 0) || x !== targetX || y !== targetY;
      },
      dispose
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
