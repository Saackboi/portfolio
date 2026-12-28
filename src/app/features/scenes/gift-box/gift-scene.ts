import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createThreeResources } from '../../../shared/three/three-renderer';
import {
  armRest, BODY_R, BOX, knotSamples, LID_BOTTOM, LID_CENTER, LID_R, LID_TOP, loopSamples,
  openBoxGeometry, ribbonGeometry, type RibbonSample
} from './gift-geometry';
import {
  AURA_VERT, FLOOR_FRAG, makeAura, makeSparks, premultipliedBlend, SEAM_FRAG, seededRandom,
  type GiftEffectsLook, type Rgb
} from './gift-effects';

const LOOP_PERIOD = 8;
const HOP_START = 5.2 / LOOP_PERIOD;
const HOP_LENGTH = 2.3 / LOOP_PERIOD;
const TAU = Math.PI * 2;

export type GiftTheme = 'dark' | 'light';
interface GiftLook extends GiftEffectsLook {
  paper: string;
  paperRough: number;
  paperSheen: number;
  paperSheenColor?: string;
  paperCoat: number;
  ribbon: string;
  ribbonSheen: string;
  ribbonSheenAmount?: number;
  floorGlow: number;
  shadow: number;
  exposure: number;
  env: number;
  key: number;
  rimColor: string;
  rim: number;
  fill: number;
}

const THEMES: Record<GiftTheme, GiftLook> = {
  dark: {
    paper: '#f2eef7',
    paperRough: 0.62,
    paperSheen: 0.35,
    paperCoat: 0.06,
    ribbon: '#7134e6',
    ribbonSheen: '#c9a8ff',
    glow: [0.55, 0.36, 1.0],
    core: [1.0, 0.97, 1.0],
    auraOpacity: 0.95,
    floorGlow: 0.5,
    sparkOpacity: 1,
    shadow: 0.3,
    exposure: 1,
    env: 0.6,
    key: 2.2,
    rimColor: '#b996ff',
    rim: 1.7,
    fill: 0.9
  },
  light: {
    paper: '#b264ff',
    paperRough: 0.5,
    paperSheen: 0.25,
    paperSheenColor: '#c3a8ff',
    paperCoat: 0.3,
    ribbon: '#f6f3fa',
    ribbonSheen: '#ffffff',
    ribbonSheenAmount: 0.25,
    glow: [0.62, 0.4, 1.0],
    core: [0.52, 0.27, 0.95],
    auraOpacity: 0.42,
    floorGlow: 0.22,
    sparkOpacity: 0.85,
    shadow: 0.34,
    exposure: 1.05,
    env: 0.8,
    key: 2.6,
    rimColor: '#c9b0ff',
    rim: 1.6,
    fill: 1.1
  }
};

const paperTexture = () => {
  const random = seededRandom(23);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  const image = ctx.createImageData(size, size);
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i += 1) field[i] = random();
  const at = (x: number, y: number) => field[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5;
      const i = (y * size + x) * 4;
      image.data[i] = 128 + dx * 60;
      image.data[i + 1] = 128 + dy * 60;
      image.data[i + 2] = 255;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
};

const studioEnvironment = () => {
  const env = new THREE.Scene();
  const sky = new THREE.SphereGeometry(10, 48, 24);
  const colors: number[] = [];
  const p = sky.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i) / 10;
    const v = y > 0 ? 0.42 + 0.3 * y : 0.42 + 0.28 * y;
    colors.push(v, v, v * 1.02);
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  env.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (w: number, h: number, intensity: number, position: THREE.Vector3, color = '#ffffff') => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    mesh.position.copy(position);
    mesh.lookAt(0, 0, 0);
    env.add(mesh);
  };
  panel(6, 4, 3.2, new THREE.Vector3(-4, 6, 4));
  panel(2, 7, 2.2, new THREE.Vector3(6, 2, -3), '#efe6ff');
  panel(7, 2, 1.1, new THREE.Vector3(0, 1, 7));
  return env;
};

const shadowTexture = () => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    g.addColorStop(t, `rgba(0,0,0,${Math.exp(-t * t * 4.5) * (1 - t * t)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
};

const paperShader = (material: THREE.MeshPhysicalMaterial, body: boolean) => {
  material.customProgramCacheKey = () => (body ? 'gift-paper-body' : 'gift-paper-lid');
  const ao = { uRibbonCut: { value: body ? -10 : 10 }, uRibbonFade: { value: 1 }, uBowFade: { value: 1 } };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, ao);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGiftPos;\nvarying vec3 vGiftNormal;\nuniform float uOffsetY;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGiftPos = transformed + vec3(0.0, uOffsetY, 0.0);\nvGiftNormal = normal;'
      );
    shader.uniforms['uOffsetY'] = { value: body ? 0 : LID_CENTER };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGiftPos;
varying vec3 vGiftNormal;
uniform float uRibbonCut;
uniform float uRibbonFade;
uniform float uBowFade;
float giftAO(vec3 p, vec3 n) {
  vec3 an = abs(n);
  float d = an.y > 0.5 ? min(abs(p.x), abs(p.z)) : (an.z > an.x ? abs(p.x) : abs(p.z));
  float e = max(d - ${(BOX.ribbon / 2).toFixed(4)}, 0.0);
  float cover = uRibbonFade;
  ${
    body
      ? 'cover *= smoothstep(uRibbonCut + 0.06, uRibbonCut + 0.1, p.y);'
      : `float s = an.y > 0.5 ? max(abs(p.x), abs(p.z)) : ${(BOX.lidW / 2 - LID_R + (LID_R * Math.PI) / 2).toFixed(4)} + (${(LID_TOP - LID_R).toFixed(4)} - p.y);
  cover *= 1.0 - smoothstep(uRibbonCut - 0.11, uRibbonCut - 0.07, s);`
  }
  float ao = 1.0 - 0.34 * exp(-e / 0.009) * cover;
  ${
    body
      ? `float u = max(${LID_BOTTOM.toFixed(4)} - p.y, 0.0);
  ao *= 1.0 - 0.62 * exp(-u / 0.028) * (1.0 - an.y);
  ao *= 1.0 - 0.18 * exp(-(p.y + ${(BOX.h / 2).toFixed(4)}) / 0.05);`
      : `float r = length(p.xz * vec2(1.0, 1.25));
  ao *= 1.0 - 0.32 * exp(-r * r / 0.035) * step(0.5, n.y) * uBowFade;`
  }
  return ao;
}`
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat giftOcc = giftAO(vGiftPos, vGiftNormal);\ndiffuseColor.rgb *= giftOcc;'
      )
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= giftOcc;');
  };
  return ao;
};

const rgbOf = (hex: string): Rgb => {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, c => c + c) : value;
  const n = parseInt(full.slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const mixHex = (hex: string, to: number, t: number) => {
  const c = rgbOf(hex).map(v => Math.round((v + (to - v) * t) * 255));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
};

export interface GiftSceneAppearance {
  theme: GiftTheme;
  boxColor: string;
  ribbonColor: string;
}

export const createGiftScene = (
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  resources: ReturnType<typeof createThreeResources>,
  { theme, boxColor, ribbonColor }: GiftSceneAppearance
) => {
  const look = { ...THEMES[theme] };
  if (boxColor) {
    look.paper = boxColor;
    look.paperSheenColor = mixHex(boxColor, 1, 0.5);
    look.paperRough = 0.52;
    look.paperCoat = 0.18;
  }
  if (ribbonColor) {
    const glow = rgbOf(ribbonColor);
    look.ribbon = ribbonColor;
    look.ribbonSheen = mixHex(ribbonColor, 1, 0.55);
    look.ribbonSheenAmount = 0.5;
    look.glow = glow;
    const core = (channel: number) => theme === 'light' ? channel * 0.85 : channel + (1 - channel) * 0.8;
    look.core = [core(glow[0]), core(glow[1]), core(glow[2])];
    look.rimColor = mixHex(ribbonColor, 1, 0.45);
  }
  const root = new THREE.Group();
  scene.add(root);
  const gift = new THREE.Group();
  root.add(gift);

  const paperNormal = resources.own(paperTexture());
  const paperParams = {
    color: look.paper,
    roughness: look.paperRough,
    metalness: 0,
    sheen: look.paperSheen,
    sheenColor: new THREE.Color(look.paperSheenColor || '#ffffff'),
    sheenRoughness: 0.8,
    clearcoat: look.paperCoat,
    clearcoatRoughness: theme === 'light' ? 0.34 : 0.6,
    normalMap: paperNormal,
    normalScale: new THREE.Vector2(0.1, 0.1)
  };
  const bodyPaper = resources.own(new THREE.MeshPhysicalMaterial(paperParams));
  const lidPaper = resources.own(new THREE.MeshPhysicalMaterial(paperParams));
  const bodyAo = paperShader(bodyPaper, true);
  const lidAo = paperShader(lidPaper, false);

  const ribbonMat = resources.own(new THREE.MeshPhysicalMaterial({
    color: look.ribbon,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0,
    specularIntensity: 0.55,
    sheen: look.ribbonSheenAmount ?? 0.6,
    sheenColor: new THREE.Color(look.ribbonSheen),
    sheenRoughness: 0.5
  }));

  const body = new THREE.Mesh(openBoxGeometry(BOX.w, BOX.h, BODY_R, 0.026), bodyPaper);
  body.receiveShadow = true;
  body.castShadow = true;
  gift.add(body);
  const lid = new THREE.Group();
  lid.position.y = LID_CENTER;
  gift.add(lid);
  const lidMesh = new THREE.Mesh(new RoundedBoxGeometry(BOX.lidW, BOX.lidH, BOX.lidW, 8, LID_R), lidPaper);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lid.add(lidMesh);
  const lidAnchor = new THREE.Group();
  lidAnchor.position.y = -LID_CENTER;
  lid.add(lidAnchor);

  const lidArmAO = (p: THREE.Vector3) => {
    const d2 = p.x * p.x + p.z * p.z;
    return 1 - 0.45 * Math.exp(-d2 / 0.014);
  };
  const wallArmAO = (p: THREE.Vector3) => {
    const u = LID_BOTTOM - p.y;
    return u < 0 ? 0.35 : 1 - 0.6 * Math.exp(-u / 0.03);
  };
  const arms = [0, 1, 2, 3].map((j: number) => {
    const rest = armRest(j);
    const lidGeometry = ribbonGeometry(rest.lidArm, BOX.ribbon, { ao: lidArmAO });
    const wallGeometry = ribbonGeometry(rest.wallArm, BOX.ribbon, { ao: wallArmAO });
    const lidMeshArm = new THREE.Mesh(lidGeometry, ribbonMat);
    const wallMeshArm = new THREE.Mesh(wallGeometry, ribbonMat);
    const group = new THREE.Group();
    gift.add(group);
    [lidMeshArm, wallMeshArm].forEach(m => {
      m.castShadow = true;
      m.receiveShadow = true;
    });
    group.add(wallMeshArm);
    lidAnchor.add(lidMeshArm);
    return { rest, lidGeometry, wallGeometry, lidMesh: lidMeshArm, wallMesh: wallMeshArm };
  });

  const bow = new THREE.Group();
  lidAnchor.add(bow);
  const bowSpin = new THREE.Group();
  bowSpin.rotation.y = -0.55;
  bow.add(bowSpin);
  const radial = new THREE.Vector3();
  [-1, 1].forEach(sign => {
    const { samples, centroid } = loopSamples(sign);
    const ao = (p: THREE.Vector3, n: THREE.Vector3, s: RibbonSample) => {
      radial.subVectors(p, centroid).normalize();
      const inner = Math.max(0, -n.dot(radial));
      return (1 - 0.42 * inner) * (0.62 + 0.38 * (s.pinch ?? 0));
    };
    const mesh = new THREE.Mesh(ribbonGeometry(samples, 0.158, { closed: true, ao }), ribbonMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bowSpin.add(mesh);
  });
  const knot = new THREE.Mesh(
    ribbonGeometry(knotSamples(), 0.13, { closed: true, ao: (_point: THREE.Vector3, n: THREE.Vector3) => 1 - 0.35 * Math.max(0, -n.y) }),
    ribbonMat
  );
  knot.castShadow = true;
  knot.receiveShadow = true;
  bowSpin.add(knot);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: look.shadow, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -BOX.h / 2 - 0.004;
  root.add(shadow);

  const aura = makeAura(look);
  scene.add(aura);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.ShaderMaterial({
      vertexShader: AURA_VERT,
      fragmentShader: FLOOR_FRAG,
      uniforms: { uColor: { value: new THREE.Vector3(...look.glow) }, uOpacity: { value: look.floorGlow } },
      ...premultipliedBlend
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -BOX.h / 2 - 0.006;
  floor.renderOrder = -1;
  root.add(floor);
  const sparks = makeSparks(look);
  root.add(sparks);

  const key = new THREE.DirectionalLight('#ffffff', look.key);
  key.position.set(-3.3, 3.6, 1.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -1;
  key.shadow.camera.right = 1;
  key.shadow.camera.top = 1;
  key.shadow.camera.bottom = -1;
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 7;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  key.shadow.radius = 6;
  scene.add(key);
  const rim = new THREE.DirectionalLight(look.rimColor, look.rim);
  rim.position.set(2.6, 1.4, -2.4);
  scene.add(rim);
  const fill = new THREE.DirectionalLight('#ffffff', look.fill);
  fill.position.set(2.4, 0.8, 3.2);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const placeCamera = () => {
    const elev = 0.38;
    const dist = 6.6;
    camera.position.set(0, Math.sin(elev) * dist + 0.05, Math.cos(elev) * dist);
    camera.lookAt(0, 0.08, 0);
  };
  placeCamera();
  root.rotation.y = 0.62;

  const auraAt = new THREE.Vector3(0, 0.08, 0);
  const away = new THREE.Vector3();
  const placeAura = () => {
    away.subVectors(auraAt, camera.position).normalize();
    aura.position.copy(auraAt).addScaledVector(away, 0.9);
    aura.quaternion.copy(camera.quaternion);
  };

  const seam = new THREE.Mesh(
    new THREE.CylinderGeometry((BOX.w / 2 + 0.004) * Math.SQRT2, (BOX.w / 2 + 0.004) * Math.SQRT2, 0.16, 4, 1, true),
    new THREE.ShaderMaterial({
      vertexShader: AURA_VERT,
      fragmentShader: SEAM_FRAG,
      uniforms: {
        uColor: { value: new THREE.Vector3(...look.glow) },
        uCore: { value: new THREE.Vector3(...look.core) },
        uOpacity: { value: 0 }
      },
      side: THREE.DoubleSide,
      ...premultipliedBlend
    })
  );
  seam.rotation.y = Math.PI / 4;
  seam.position.y = LID_BOTTOM - 0.08;
  seam.renderOrder = 1;
  gift.add(seam);

  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const smooth = (v: number) => {
    const x = clamp01(v);
    return x * x * (3 - 2 * x);
  };

  const hopPose = (phase: number, k: number) => {
    const h = (phase - HOP_START) / HOP_LENGTH;
    const pose = { y: 0, squash: 0, lid: 0, tilt: 0, roll: 0, glow: 0 };
    if (h <= 0 || h >= 1 || k <= 0) return pose;
    if (h < 0.16) pose.squash = -0.05 * smooth(h / 0.16);
    else if (h < 0.22) pose.squash = -0.05 + 0.09 * smooth((h - 0.16) / 0.06);
    else if (h < 0.56) pose.squash = 0.04 * (1 - smooth((h - 0.22) / 0.2));
    else {
      const u = (h - 0.56) / 0.44;
      pose.squash = -0.045 * Math.exp(-5 * u) * Math.cos(9 * u);
    }
    const air = clamp01((h - 0.2) / 0.36);
    pose.y = 0.11 * 4 * air * (1 - air);
    const peek = clamp01((h - 0.24) / 0.42);
    const lift = Math.sin(Math.PI * peek);
    const settle = h > 0.66 ? (h - 0.66) / 0.34 : 0;
    pose.lid =
      0.05 * lift * lift + 0.008 * Math.exp(-6 * settle) * Math.abs(Math.sin(10 * settle)) * (settle > 0 ? 1 : 0);
    pose.tilt = 0.09 * lift * Math.sin(Math.PI * peek * 0.8);
    pose.roll =
      0.045 * Math.sin(Math.PI * air) +
      (h > 0.56 ? 0.018 * Math.exp(-5 * ((h - 0.56) / 0.44)) * Math.sin(12 * ((h - 0.56) / 0.44)) : 0);
    pose.glow = lift;
    (Object.keys(pose) as (keyof typeof pose)[]).forEach(key => {
      pose[key] *= k;
    });
    return pose;
  };

  const idle = (time: number, calm = 0) => {
    const phase = (((time / LOOP_PERIOD) % 1) + 1) % 1;
    const wave = phase * TAU * 2;
    const s = Math.sin(wave);
    const c = Math.cos(wave);
    const hop = hopPose(phase, 1 - calm);
    const sy = 1 + hop.squash;
    const sxz = 1 - hop.squash * 0.6;
    gift.scale.set(sxz, sy, sxz);
    gift.position.y = 0.03 + 0.028 * s + hop.y + (BOX.h / 2) * (sy - 1);
    root.rotation.y = 0.62 + 0.07 * Math.sin(phase * TAU + 0.6);
    gift.rotation.z = 0.012 * c + hop.roll;
    gift.rotation.x = 0.01 * s;
    lid.position.set(0, LID_CENTER + hop.lid, 0);
    lid.rotation.set(hop.tilt, 0, -hop.tilt * 0.4);
    const lift = 0.03 + 0.028 * s + hop.y;
    shadow.scale.setScalar(1 - lift * 0.6);
    shadow.material.opacity = look.shadow * (1 - lift * 2.2);
    floor.material.uniforms['uOpacity'].value =
      look.floorGlow * (0.9 + 0.1 * Math.sin(phase * TAU * 2)) * (1 + 0.25 * hop.glow) * (1 - hop.y * 2.5);
    sparks.material.uniforms['uPhase'].value = (phase * 2) % 1;
    aura.material.uniforms['uOpacity'].value =
      look.auraOpacity * (0.88 + 0.12 * Math.sin(phase * TAU * 2)) * (1 + 0.35 * hop.glow);
    seam.material.uniforms['uOpacity'].value = hop.glow * (theme === 'light' ? 0.6 : 0.85);
  };

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = look.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = studioEnvironment();
  const studioResources = createThreeResources();
  studioResources.trackTree(studio);
  try {
    scene.environment = resources.own(pmrem.fromScene(studio, 0.035)).texture;
    scene.environmentIntensity = look.env;
  } finally {
    pmrem.dispose();
    studioResources.dispose();
  }

  const render = () => {
    placeAura();
    renderer.render(scene, camera);
  };

  idle(0);

  return {
    seam, bodyPaper, lidPaper, bodyAo, lidAo, scene, root, gift, body, lid, arms, bow,
    shadow, floor, aura, sparks, camera, look, idle, render, theme, renderer
  };
};

export type GiftScene = ReturnType<typeof createGiftScene>;
