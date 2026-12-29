import * as THREE from 'three';

const TAU = Math.PI * 2;

export type Rgb = [number, number, number];

export interface GiftEffectsLook {
  glow: Rgb;
  core: Rgb;
  auraOpacity: number;
  sparkOpacity: number;
}

export const seededRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const SPARK_VERT = `
attribute vec4 aSeed;
attribute vec4 aLife;
uniform float uPhase;
uniform float uScale;
varying float vAlpha;
varying float vBokeh;
void main() {
  float life = fract(uPhase * aLife.y + aLife.x);
  float ang = aSeed.x + life * aLife.z;
  float rad = aSeed.y * (1.0 + 0.12 * life);
  vec3 p = vec3(cos(ang) * rad, aSeed.z + life * aSeed.w, sin(ang) * rad);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float fade = smoothstep(0.0, 0.28, life) * (1.0 - smoothstep(0.62, 1.0, life));
  float tw = 0.78 + 0.22 * sin(6.2831853 * (uPhase * 2.0 + aLife.x * 5.0));
  vBokeh = step(aLife.w, 0.5);
  float cz = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
  float front = smoothstep(cz - 0.25, cz + 0.2, mv.z);
  vAlpha = fade * tw * mix(1.0, 0.32 * (1.0 - front), vBokeh);
  float size = mix(0.1 + 0.08 * fract(aLife.x * 13.7), 0.26 + 0.14 * fract(aLife.x * 5.3), vBokeh);
  gl_PointSize = size * uScale / -mv.z;
}
`;

export const SPARK_FRAG = `
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uOpacity;
varying float vAlpha;
varying float vBokeh;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  if (r2 >= 1.0) discard;
  float halo = exp(-r2 * 3.0) * (1.0 - r2) * (1.0 - r2);
  float core = exp(-r2 * 18.0);
  float spark = halo * 0.5 + core * 0.85;
  float soft = halo * 0.85;
  float total = mix(spark, soft, vBokeh);
  float a = min(total * vAlpha * uOpacity, 1.0);
  vec3 c = mix(uColor, uCore, clamp(core * (1.0 - vBokeh) / max(total, 1e-4), 0.0, 1.0));
  gl_FragColor = vec4(c * a, a);
}
`;

export const AURA_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const AURA_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 >= 1.0) discard;
  float edge = (1.0 - r2) * (1.0 - r2);
  float wide = exp(-r2 * 2.2) * edge;
  float tight = exp(-r2 * 7.5) * edge;
  float a = (wide * 0.55 + tight * 0.6) * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export const FLOOR_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 >= 1.0) discard;
  float a = exp(-r2 * 3.0) * (1.0 - r2) * (1.0 - r2) * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export const SEAM_FRAG = `
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float v = vUv.y * 0.5 + 0.5;
  float a = (pow(v, 5.0) * 0.8 + pow(v, 24.0) * 0.6) * uOpacity;
  vec3 c = mix(uColor, uCore, pow(v, 10.0));
  gl_FragColor = vec4(c * a, a);
}
`;

export const premultipliedBlend = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor
} as const;

export const makeSparks = (look: GiftEffectsLook) => {
  const random = seededRandom(71);
  const count = 46;
  const seed = new Float32Array(count * 4);
  const life = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const bokeh = i % 6 === 0;
    seed[i * 4] = random() * TAU;
    seed[i * 4 + 1] = bokeh ? 0.85 + random() * 0.3 : 0.6 + random() * 0.45;
    seed[i * 4 + 2] = -0.5 + random() * 0.5;
    seed[i * 4 + 3] = 0.4 + random() * 0.45;
    life[i * 4] = (i + random() * 0.6) / count;
    life[i * 4 + 1] = 1;
    life[i * 4 + 2] = (random() < 0.5 ? -1 : 1) * (0.25 + random() * 0.4);
    life[i * 4 + 3] = bokeh ? 0.2 : 0.7 + random() * 0.3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geometry.setAttribute('aLife', new THREE.BufferAttribute(life, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  const material = new THREE.ShaderMaterial({
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    uniforms: {
      uPhase: { value: 0 },
      uScale: { value: 600 },
      uColor: { value: new THREE.Vector3(...look.glow) },
      uCore: { value: new THREE.Vector3(...look.core) },
      uOpacity: { value: look.sparkOpacity }
    },
    ...premultipliedBlend
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 2;
  return points;
};

export const makeAura = (look: GiftEffectsLook) => {
  const material = new THREE.ShaderMaterial({
    vertexShader: AURA_VERT,
    fragmentShader: AURA_FRAG,
    uniforms: { uColor: { value: new THREE.Vector3(...look.glow) }, uOpacity: { value: look.auraOpacity } },
    ...premultipliedBlend
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), material);
  mesh.renderOrder = -1;
  return mesh;
};
