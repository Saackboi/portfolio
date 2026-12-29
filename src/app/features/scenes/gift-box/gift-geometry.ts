import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BOX = {
  w: 1,
  h: 0.86,
  lidW: 1.065,
  lidH: 0.25,
  lidOverlap: 0.19,
  ribbon: 0.15,
  lift: 0.0035
} as const;
export const BODY_TOP = BOX.h / 2;
export const LID_BOTTOM = BODY_TOP - BOX.lidOverlap;
export const LID_TOP = LID_BOTTOM + BOX.lidH;
export const LID_CENTER = (LID_TOP + LID_BOTTOM) / 2;
const TAU = Math.PI * 2;

const RIB_T = 0.024;

const ring = (() => {
  const pts: { s: number; cap: number; a: number }[] = [];
  const flat = 5;
  const cap = 6;
  for (let i = 0; i < flat; i += 1) pts.push({ s: -1 + (2 * i) / (flat - 1), cap: 0, a: Math.PI / 2 });
  for (let i = 1; i < cap; i += 1) pts.push({ s: 1, cap: 1, a: Math.PI / 2 - (Math.PI * i) / cap });
  for (let i = 0; i < flat; i += 1) pts.push({ s: 1 - (2 * i) / (flat - 1), cap: 0, a: -Math.PI / 2 });
  for (let i = 1; i < cap; i += 1) pts.push({ s: -1, cap: 1, a: -Math.PI / 2 - (Math.PI * i) / cap });
  return pts;
})();
const RING = ring.length;

export interface RibbonSample {
  p: THREE.Vector3;
  n: THREE.Vector3;
  t: THREE.Vector3;
  w?: number;
  pinch?: number;
}

type RibbonOcclusion = (point: THREE.Vector3, normal: THREE.Vector3, sample: RibbonSample) => number;

class RibbonGeometry extends THREE.BufferGeometry {
  readonly bitangent = new THREE.Vector3();
  readonly point = new THREE.Vector3();
  readonly normal = new THREE.Vector3();

  constructor(readonly width: number, readonly ao?: RibbonOcclusion) {
    super();
  }
}

export const ribbonGeometry = (
  samples: RibbonSample[],
  width: number,
  { closed = false, ao }: { closed?: boolean; ao?: RibbonOcclusion } = {}
) => {
  const count = samples.length;
  const positions = new Float32Array(count * RING * 3);
  const normals = new Float32Array(count * RING * 3);
  const colors = new Float32Array(count * RING * 3).fill(1);
  const index: number[] = [];
  const rows = closed ? count : count - 1;
  for (let i = 0; i < rows; i += 1) {
    const i2 = (i + 1) % count;
    for (let k = 0; k < RING; k += 1) {
      const k2 = (k + 1) % RING;
      const a = i * RING + k;
      const b = i * RING + k2;
      const c = i2 * RING + k;
      const d = i2 * RING + k2;
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new RibbonGeometry(width, ao);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(index);
  writeRibbon(geometry, samples);
  return geometry;
};

export const writeRibbon = (geometry: RibbonGeometry, samples: RibbonSample[]) => {
  const { width, ao, bitangent, point, normal } = geometry;
  const count = samples.length;
  const position = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const colors = geometry.getAttribute('color');
  const r = RIB_T / 2;
  for (let i = 0; i < count; i += 1) {
    const s = samples[i];
    bitangent.crossVectors(s.t, s.n).normalize();
    const half = Math.max((s.w ?? 1) * width * 0.5 - r, 0.001);
    for (let k = 0; k < RING; k += 1) {
      const q = ring[k];
      const ca = Math.cos(q.a);
      const sa = Math.sin(q.a);
      const px = q.s * half + (q.cap ? ca * r : 0);
      const py = r + sa * r;
      const index = i * RING + k;
      point.copy(s.p).addScaledVector(bitangent, px).addScaledVector(s.n, py);
      normal.copy(bitangent)
        .multiplyScalar(q.cap ? ca : 0)
        .addScaledVector(s.n, q.cap ? sa : Math.sign(sa))
        .normalize();
      position.setXYZ(index, point.x, point.y, point.z);
      normals.setXYZ(index, normal.x, normal.y, normal.z);
      const shade = ao?.(point, normal, s) ?? 1;
      colors.setXYZ(index, shade, shade, shade);
    }
  }
  position.needsUpdate = true;
  normals.needsUpdate = true;
  colors.needsUpdate = true;
  geometry.computeBoundingSphere();
};

const sampleSegment = (out: RibbonSample[], a: THREE.Vector3, b: THREE.Vector3, normal: THREE.Vector3, steps: number) => {
  const t = new THREE.Vector3().subVectors(b, a).normalize();
  for (let i = 0; i < steps; i += 1) {
    out.push({ p: new THREE.Vector3().lerpVectors(a, b, i / steps), n: normal.clone(), t: t.clone() });
  }
};

const sampleArc = (out: RibbonSample[], center: THREE.Vector3, r: number, axis: THREE.Vector3, startDir: THREE.Vector3, steps: number) => {
  for (let i = 0; i < steps; i += 1) {
    const n = startDir.clone().applyAxisAngle(axis, (Math.PI / 2) * (i / steps));
    out.push({ p: center.clone().addScaledVector(n, r), n, t: n.clone().applyAxisAngle(axis, Math.PI / 2) });
  }
};

export const LID_R = 0.036;
export const BODY_R = 0.03;

export const armRest = (j: number) => {
  const dir = new THREE.Vector3(Math.sin((j * Math.PI) / 2), 0, Math.cos((j * Math.PI) / 2));
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const axis = new THREE.Vector3().crossVectors(up, dir).normalize();
  const L = BOX.lift;
  const lidHalf = BOX.lidW / 2;
  const r = LID_R;
  const at = (d: number, y: number) => new THREE.Vector3(0, y, 0).addScaledVector(dir, d);
  const lidArm: RibbonSample[] = [];
  const top = LID_TOP + L;
  const cross = j % 2 ? RIB_T * 0.85 : 0;
  const steps = 26;
  for (let i = 0; i < steps; i += 1) {
    const d = (lidHalf - r) * (i / steps);
    const k = Math.min(1, Math.max(0, (d - 0.05) / 0.09));
    const y = top + cross * (1 - k * k * (3 - 2 * k));
    lidArm.push({ p: at(d, y), n: up.clone(), t: dir.clone() });
  }
  sampleArc(lidArm, at(lidHalf - r, LID_TOP - r), r + L, axis, up, 9);
  sampleSegment(lidArm, at(lidHalf + L, LID_TOP - r), at(lidHalf + L, LID_BOTTOM + r), dir, 6);
  sampleArc(lidArm, at(lidHalf - r, LID_BOTTOM + r), r + L, axis, dir, 9);
  lidArm.push({ p: at(lidHalf - r, LID_BOTTOM - L), n: down.clone(), t: dir.clone().negate() });
  lidArm.push({ p: at(lidHalf - r - 0.012, LID_BOTTOM - L), n: down.clone(), t: dir.clone().negate() });
  for (let i = 1; i < lidArm.length; i += 1) {
    const s = lidArm[i];
    const prev = lidArm[i - 1];
    if (i < steps) s.t = new THREE.Vector3().subVectors(s.p, prev.p).normalize();
  }
  for (let i = 1; i < steps; i += 1) {
    const s = lidArm[i];
    s.n = up
      .clone()
      .sub(s.t.clone().multiplyScalar(s.t.dot(up)))
      .normalize();
  }
  const half = BOX.w / 2;
  const rb = BODY_R;
  const wallArm: RibbonSample[] = [];
  sampleSegment(wallArm, at(half + L, LID_BOTTOM + 0.05), at(half + L, -BOX.h / 2 + rb), dir, 26);
  sampleArc(wallArm, at(half - rb, -BOX.h / 2 + rb), rb + L, axis, dir, 9);
  wallArm.push({ p: at(half - rb, -BOX.h / 2 - L), n: down.clone(), t: dir.clone().negate() });
  wallArm.push({ p: at(half - rb - 0.02, -BOX.h / 2 - L), n: down.clone(), t: dir.clone().negate() });
  return { lidArm, wallArm };
};

const BOW_RY = 0.034;
const BOW_RZ = 0.062;
export const BOW_Y = LID_TOP + BOX.lift + RIB_T * 1.85 + BOW_RY + RIB_T * 0.6;

export const loopSamples = (sign: number) => {
  const pts = [
    [0.0, 0.0],
    [0.06, 0.055],
    [0.13, 0.135],
    [0.225, 0.192],
    [0.32, 0.2],
    [0.38, 0.152],
    [0.378, 0.082],
    [0.305, 0.032],
    [0.18, 0.004],
    [0.07, -0.006]
  ];
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([u, v]) => new THREE.Vector3(u * sign * 1.42, v * 1.02, 0)),
    true,
    'centripetal'
  );
  const q = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.62 * sign)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.14 * sign))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.22));
  const plane = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const out: RibbonSample[] = [];
  const n = 84;
  for (let i = 0; i < n; i += 1) {
    const t = i / n;
    const p = curve.getPointAt(t).applyQuaternion(q);
    const tan = curve.getTangentAt(t).applyQuaternion(q);
    const nn = new THREE.Vector3().crossVectors(tan, plane).normalize();
    const pinch = Math.min(1, Math.min(t, 1 - t) / 0.2);
    const w = 0.55 + 0.45 * pinch * pinch * (3 - 2 * pinch);
    out.push({ p: p.add(new THREE.Vector3(0, BOW_Y, 0)), n: nn, t: tan, w, pinch });
  }
  const centroid = out.reduce((acc, s) => acc.add(s.p), new THREE.Vector3()).multiplyScalar(1 / out.length);
  const facing = out.reduce((acc, s) => acc + s.n.dot(new THREE.Vector3().subVectors(s.p, centroid)), 0);
  if (facing < 0) out.forEach(s => s.n.negate());
  return { samples: out, centroid };
};

export const knotSamples = () => {
  const out: RibbonSample[] = [];
  const n = 40;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    const p = new THREE.Vector3(0, BOW_Y + Math.sin(a) * BOW_RY, Math.cos(a) * BOW_RZ);
    const nrm = new THREE.Vector3(0, Math.sin(a) / BOW_RY, Math.cos(a) / BOW_RZ).normalize();
    const t = new THREE.Vector3(0, Math.cos(a) * BOW_RY, -Math.sin(a) * BOW_RZ).normalize();
    out.push({ p, n: nrm, t, w: 1 });
  }
  return out;
};

const roundedSquare = (size: number, r: number) => {
  const shape = new THREE.Shape();
  const h = size / 2;
  shape.moveTo(-h + r, -h);
  shape.lineTo(h - r, -h);
  shape.quadraticCurveTo(h, -h, h, -h + r);
  shape.lineTo(h, h - r);
  shape.quadraticCurveTo(h, h, h - r, h);
  shape.lineTo(-h + r, h);
  shape.quadraticCurveTo(-h, h, -h, h - r);
  shape.lineTo(-h, -h + r);
  shape.quadraticCurveTo(-h, -h, -h + r, -h);
  return shape;
};

export const openBoxGeometry = (size: number, height: number, radius: number, wall: number) => {
  const bevel = 0.003;
  const outer = roundedSquare(size - bevel * 2, radius);
  const inner = roundedSquare(size - wall * 2 + bevel * 2, Math.max(0.004, radius - wall));
  outer.holes.push(inner);
  const ring = new THREE.ExtrudeGeometry(outer, {
    depth: height - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10
  });
  ring.rotateX(-Math.PI / 2);
  ring.translate(0, -height / 2 + bevel, 0);
  const inside = size - wall * 2;
  const floor = new THREE.BoxGeometry(inside, wall, inside);
  floor.translate(0, -height / 2 + wall / 2, 0);
  const floorTriangles = floor.toNonIndexed();
  const merged = mergeGeometries([ring, floorTriangles]);
  ring.dispose();
  floor.dispose();
  floorTriangles.dispose();
  if (!merged) throw new Error('Gift box geometry could not be merged');
  return toCreasedNormals(merged, Math.PI / 3.2);
};
