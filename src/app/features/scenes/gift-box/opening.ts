import * as THREE from 'three';
import { BOX, BODY_TOP, LID_BOTTOM, LID_CENTER, BOW_Y, writeRibbon, type RibbonSample } from './gift-geometry';
import { SPARK_FRAG, AURA_VERT, AURA_FRAG, premultipliedBlend, seededRandom } from './gift-effects';
import type { GiftScene } from './gift-scene';

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => {
  const v = clamp01(t);
  return v * v * (3 - 2 * v);
};
const easeInOut = (t: number) => {
  const v = clamp01(t);
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
};
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeIn = (t: number) => Math.pow(clamp01(t), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const settle = (t: number) => {
  const v = clamp01(t);
  if (v >= 1) return 1;
  return 1 - Math.exp(-7 * v) * Math.cos(6.2 * v) * (1 - v);
};

export const TIMES = {
  fly: 0.82,
  wall: 0.92,
  wallDur: 0.3,
  lidArms: 1.16,
  lidDur: 0.3,
  bow: 1.38,
  charge: 1.5,
  pop: 1.98,
  reveal: 1.1
} as const;
export const OPEN_END = TIMES.pop + TIMES.reveal;

const BURST_VERT = `
attribute vec3 aDir;
attribute vec4 aParams;
uniform float uTime;
uniform float uScale;
uniform vec3 uOrigin;
varying float vAlpha;
varying float vBokeh;
void main() {
  float t = max(uTime - aParams.w, 0.0);
  float life = aParams.z;
  float k = clamp(t / life, 0.0, 1.0);
  float drag = 3.2;
  vec3 p = uOrigin + aDir * aParams.x * (1.0 - exp(-drag * t)) / drag + vec3(0.0, -0.9, 0.0) * t * t;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float on = step(aParams.w, uTime) * smoothstep(0.0, 0.04, t);
  vAlpha = on * (1.0 - k) * (1.0 - k) * step(k, 0.999);
  vBokeh = 0.0;
  gl_PointSize = aParams.y * (1.0 - 0.4 * k) * uScale / -mv.z;
}
`;

interface BurstSpread {
  up: number;
  upRange: number;
  speed: number;
  size: number;
  life: number;
  delay: number;
}

export interface GiftFrame {
  x: number;
  y: number;
  size: number;
}

export interface OpeningPlan {
  width: number;
  height: number;
  time: number;
  from: GiftFrame;
  to: GiftFrame;
}

const makeBurst = (look: GiftScene['look'], count: number, seed: number, spread: BurstSpread) => {
  const random = seededRandom(seed);
  const dir = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const a = random() * TAU;
    const up = spread.up + random() * spread.upRange;
    const h = Math.sqrt(Math.max(0, 1 - up * up));
    dir[i * 3] = Math.cos(a) * h;
    dir[i * 3 + 1] = up;
    dir[i * 3 + 2] = Math.sin(a) * h;
    params[i * 4] = spread.speed * (0.35 + random() * 0.65);
    params[i * 4 + 1] = spread.size * (0.6 + random() * 0.8);
    params[i * 4 + 2] = spread.life * (0.55 + random() * 0.45);
    params[i * 4 + 3] = random() * spread.delay;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  geometry.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const material = new THREE.ShaderMaterial({
    vertexShader: BURST_VERT,
    fragmentShader: SPARK_FRAG,
    uniforms: {
      uTime: { value: -1 },
      uScale: { value: 600 },
      uOrigin: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Vector3(...look.glow) },
      uCore: { value: new THREE.Vector3(...look.core) },
      uOpacity: { value: look.sparkOpacity }
    },
    ...premultipliedBlend
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 3;
  points.frustumCulled = false;
  return points;
};

export const createOpening = (gift: GiftScene) => {
  const { scene, root, camera, look, lid, bow, arms, body, renderer } = gift;

  const seam = gift.seam;

  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.ShaderMaterial({
      vertexShader: AURA_VERT,
      fragmentShader: AURA_FRAG,
      uniforms: { uColor: { value: new THREE.Vector3(...look.core) }, uOpacity: { value: 0 } },
      ...premultipliedBlend,
      depthTest: false
    })
  );
  flash.renderOrder = 5;
  flash.visible = false;
  scene.add(flash);

  const bowBurst = makeBurst(look, 46, 31, { up: 0.1, upRange: 0.9, speed: 2.2, size: 0.11, life: 0.9, delay: 0.06 });
  bowBurst.material.uniforms['uOrigin'].value.set(0, BOW_Y + 0.05, 0);
  gift.gift.add(bowBurst);
  const popBurst = makeBurst(look, 170, 77, {
    up: -0.15,
    upRange: 1.1,
    speed: 4.6,
    size: 0.12,
    life: 0.95,
    delay: 0.06
  });
  popBurst.material.uniforms['uOrigin'].value.set(0, BODY_TOP, 0);
  gift.gift.add(popBurst);

  const retract = arms.map(arm => {
    const build = (rest: RibbonSample[]) => {
      const lengths = [0];
      for (let i = 1; i < rest.length; i += 1) lengths.push(lengths[i - 1] + rest[i].p.distanceTo(rest[i - 1].p));
      const work = rest.map(s => ({ p: s.p.clone(), n: s.n.clone(), t: s.t.clone(), w: s.w }));
      return { rest, lengths, total: lengths[lengths.length - 1], work };
    };
    return { lid: build(arm.rest.lidArm), wall: build(arm.rest.wallArm) };
  });

  const writeTrim = (path: (typeof retract)[number]['lid'], geometry: Parameters<typeof writeRibbon>[0], visible: number) => {
    const { rest, lengths, total, work } = path;
    const n = rest.length;
    const length = Math.max(0.0005, Math.min(total, visible));
    let i0 = 0;
    for (let i = 0; i < n; i += 1) {
      const s = (length * i) / (n - 1);
      while (i0 < n - 2 && lengths[i0 + 1] < s) i0 += 1;
      const span = lengths[i0 + 1] - lengths[i0] || 1;
      const u = clamp01((s - lengths[i0]) / span);
      const out = work[i];
      out.p.lerpVectors(rest[i0].p, rest[i0 + 1].p, u);
      out.n.lerpVectors(rest[i0].n, rest[i0 + 1].n, u).normalize();
      out.t.lerpVectors(rest[i0].t, rest[i0 + 1].t, u).normalize();
      if (visible < total) {
        const tail = clamp01(1 - (length - s) / 0.09);
        out.p.addScaledVector(out.n, 0.05 * tail * tail);
        out.n.addScaledVector(out.t, -0.9 * tail * tail).normalize();
      }
    }
    writeRibbon(geometry, work);
  };

  const frameAt = (t: number, plan: OpeningPlan) => {
    const u = easeInOut(t / TIMES.fly);
    const a = plan.from;
    const b = plan.to;
    const ax = a.x + a.size / 2;
    const ay = a.y + a.size / 2;
    const bx = b.x + b.size / 2;
    const by = b.y + b.size / 2;
    const cx = lerp(ax, bx, 0.62);
    const cy = Math.min(ay, by) - Math.min(260, plan.height * 0.22);
    const w0 = (1 - u) * (1 - u);
    const w1 = 2 * (1 - u) * u;
    const w2 = u * u;
    const x = w0 * ax + w1 * cx + w2 * bx;
    const y = w0 * ay + w1 * cy + w2 * by;
    const size = lerp(a.size, b.size, u);
    return { x: x - size / 2, y: y - size / 2, size };
  };

  const applyFrame = (frame: GiftFrame, plan: OpeningPlan) => {
    camera.aspect = 1;
    camera.setViewOffset(frame.size, frame.size, -frame.x, -frame.y, plan.width, plan.height);
    camera.updateProjectionMatrix();
    const scale = (frame.size * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    gift.sparks.material.uniforms['uScale'].value = scale;
    bowBurst.material.uniforms['uScale'].value = scale;
    popBurst.material.uniforms['uScale'].value = scale;
  };

  const center = new THREE.Vector3();
  const toCam = new THREE.Vector3();

  const render = (t: number, plan: OpeningPlan) => {
    const frame = frameAt(Math.min(t, TIMES.fly), plan);
    applyFrame(frame, plan);
    const time = plan.time + t;
    gift.idle(time, smooth(t / 0.3));
    const fly = easeInOut(t / TIMES.fly);
    root.rotation.y += TAU * fly;
    const lean = Math.sin(Math.PI * fly);
    gift.gift.rotation.z += -0.18 * lean;
    gift.gift.rotation.x += 0.1 * lean;
    const land = clamp01((t - TIMES.fly) / 0.5);
    if (land > 0 && land < 1) {
      const k = settle(land);
      gift.gift.position.y += -0.05 * (1 - k) * Math.sin(Math.PI * land);
    }

    const charge = clamp01((t - TIMES.charge) / (TIMES.pop - TIMES.charge));
    const rattle = charge * charge;
    const popped = t >= TIMES.pop;
    gift.gift.position.x = 0.008 * rattle * Math.sin(t * 73);
    if (!popped) {
      lid.position.y += 0.014 * rattle * Math.abs(Math.sin(t * 34));
      lid.rotation.x += 0.035 * rattle * Math.sin(t * 47);
      lid.rotation.z += 0.035 * rattle * Math.sin(t * 41 + 1);
    } else {
      const tl = (t - TIMES.pop) / 0.8;
      lid.position.set(0.35 * tl, LID_CENTER + 5.2 * tl - 1.6 * tl * tl, 0.2 * tl);
      lid.rotation.set(1.7 * tl, 0.6 * tl, -1.1 * tl);
      lid.visible = tl < 1;
    }
    const glow = popped ? 0 : smooth(charge) * (gift.theme === 'light' ? 0.05 : 0.04);
    gift.bodyPaper.emissive.setRGB(look.glow[0] * glow, look.glow[1] * glow, look.glow[2] * glow);
    gift.lidPaper.emissive.copy(gift.bodyPaper.emissive);
    const flicker = 0.85 + 0.15 * Math.sin(t * 31) * Math.sin(t * 17);
    seam.material.uniforms['uOpacity'].value = popped ? 0 : smooth(charge) * flicker * (gift.theme === 'light' ? 0.75 : 1);

    const tb = (t - TIMES.bow) / 0.5;
    const tug = clamp01((t - TIMES.wall) / (TIMES.bow - TIMES.wall));
    if (tb <= 0 && tug > 0) {
      const k = Math.sin(Math.PI * tug);
      bow.rotation.set(0.05 * k * Math.sin(t * 40), 0.08 * k * Math.sin(t * 27), 0.05 * k * Math.sin(t * 33));
      bow.position.y = -0.012 * tug;
    }
    if (tb > 0) {
      const s = Math.max(0.0001, 1 - easeIn(tb));
      bow.scale.setScalar(s);
      bow.position.set(0, BOW_Y * (1 - s) + 0.45 * easeOut(tb), 0);
      bow.rotation.set(0, 3.4 * easeOut(tb), 0.4 * tb);
      bow.visible = tb < 1;
    }
    bowBurst.material.uniforms['uTime'].value = t - TIMES.bow - 0.05;

    const wallPull = easeIn((t - TIMES.wall) / TIMES.wallDur);
    const lidPull = Math.pow(clamp01((t - TIMES.lidArms) / TIMES.lidDur), 2.2);
    arms.forEach((arm, k) => {
      const path = retract[k];
      if (wallPull > 0) {
        writeTrim(path.wall, arm.wallGeometry, path.wall.total * (1 - wallPull));
        arm.wallMesh.visible = wallPull < 1;
      }
      if (lidPull > 0) {
        writeTrim(path.lid, arm.lidGeometry, path.lid.total * (1 - lidPull));
        arm.lidMesh.visible = lidPull < 1;
      }
    });
    const wallEnd = lerp(-BOX.h / 2, LID_BOTTOM, wallPull);
    gift.bodyAo.uRibbonCut.value = popped ? 10 : wallPull > 0 ? wallEnd : -10;
    gift.lidAo.uRibbonCut.value = lidPull > 0 ? retract[0].lid.total * (1 - lidPull) : 10;
    gift.lidAo.uBowFade.value = 1 - smooth(tb);

    const aura = gift.aura.material.uniforms['uOpacity'];
    const after = clamp01((t - TIMES.pop) / 0.4);
    aura.value *= (1 + 0.9 * smooth(charge)) * (1 - after);
    gift.sparks.material.uniforms['uOpacity'].value = look.sparkOpacity * (1 - after);
    gift.floor.material.uniforms['uOpacity'].value *= (1 + 0.6 * smooth(charge)) * (1 - after);
    gift.shadow.material.opacity *= 1 - after;

    popBurst.material.uniforms['uTime'].value = t - TIMES.pop;

    const tfl = (t - TIMES.pop) / 0.6;
    flash.visible = tfl > 0 && tfl < 1;
    if (flash.visible) {
      gift.gift.localToWorld(center.set(0, BODY_TOP, 0));
      toCam.subVectors(camera.position, center).normalize();
      flash.position.copy(center).addScaledVector(toCam, 0.6);
      flash.quaternion.copy(camera.quaternion);
      flash.scale.setScalar(0.45 + 1.5 * easeOut(tfl));
      flash.material.uniforms['uOpacity'].value =
        Math.pow(1 - tfl, 2) * (gift.theme === 'light' ? 0.4 : 0.5) * smooth(tfl / 0.08);
    }

    const tp = t - TIMES.pop;
    if (tp > 0) {
      const puff = 0.07 * easeOut(tp / 0.07) * (1 - smooth((tp - 0.07) / 0.16));
      const shrink = easeIn(clamp01((tp - 0.04) / 0.36));
      const s = Math.max(0.0001, (1 + puff) * (1 - shrink));
      body.scale.set(s, s * (1 - 0.15 * shrink), s);
      body.visible = shrink < 1;
      gift.gift.position.y -= 0.08 * shrink;
    }

    gift.render();
  };

  const renderIdle = (time: number, plan: OpeningPlan) => {
    applyFrame(plan.from, plan);
    gift.idle(time);
    gift.render();
  };

  const reset = () => {
    body.visible = true;
    body.scale.setScalar(1);
    lid.visible = true;
    lid.position.set(0, LID_CENTER, 0);
    lid.rotation.set(0, 0, 0);
    bow.visible = true;
    bow.scale.setScalar(1);
    bow.position.set(0, 0, 0);
    bow.rotation.set(0, 0, 0);
    gift.gift.position.x = 0;
    arms.forEach((arm, k) => {
      writeTrim(retract[k].wall, arm.wallGeometry, retract[k].wall.total);
      writeTrim(retract[k].lid, arm.lidGeometry, retract[k].lid.total);
      arm.wallMesh.visible = true;
      arm.lidMesh.visible = true;
    });
    gift.bodyAo.uRibbonCut.value = -10;
    gift.lidAo.uRibbonCut.value = 10;
    gift.lidAo.uBowFade.value = 1;
    gift.bodyPaper.emissive.setRGB(0, 0, 0);
    gift.lidPaper.emissive.setRGB(0, 0, 0);
    flash.visible = false;
    bowBurst.material.uniforms['uTime'].value = -1;
    popBurst.material.uniforms['uTime'].value = -1;
  };

  return { render, renderIdle, reset };
};
