export interface FieldOptions {
  code: string;
  accent: string;
  theme: 'dark' | 'light';
  density: number;
  particleSize: number;
  depth: number;
  tilt: number;
  drift: number;
  dissolve: number;
  cursorForce: number;
  cursorRadius: number;
  intro: boolean;
  fontFamily: string;
  fontWeight: number;
  thickness: number;
}

export interface Field {
  dispose: () => void;
}

const VERTEX = `
attribute vec4 aPoint;
attribute float aTone;
uniform vec2 uView;
uniform float uRatio;
varying float vAlpha;
varying float vTone;
void main() {
  vec2 clip = aPoint.xy / uView * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = max(1.0, aPoint.z * uRatio);
  vAlpha = aPoint.w;
  vTone = aTone;
}`;

const FRAGMENT = `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uLift;
varying float vAlpha;
varying float vTone;
void main() {
  float reach = length(gl_PointCoord - 0.5) * 2.0;
  float cover = smoothstep(1.0, 0.55, reach) * vAlpha;
  gl_FragColor = vec4(mix(uColor, uLift, vTone) * cover, cover);
}`;

const CELL = 16;
const SPRING = 44;
const FOLLOW = 7.5;
const SETTLE = 2.4;
const FOCAL = 2.6;
const REST_TURN = -0.24;
const REST_PITCH = -0.14;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const smooth = (edge0: number, edge1: number, value: number) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const smoother = (edge0: number, edge1: number, value: number) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const easeOut = (value: number) => 1 - Math.pow(1 - clamp(value, 0, 1), 4);

const rgb = (hex: string): [number, number, number] => {
  const raw = hex.trim().replace('#', '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map(char => char + char)
          .join('')
      : raw;
  if (!/^[0-9a-f]{6}$/i.test(full)) return [0.24, 0.49, 1];
  const value = parseInt(full, 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
};

const outline = (code: string, family: string, weight: number, thickness: number) => {
  const width = 1500;
  const height = 620;
  const board = document.createElement('canvas');
  board.width = width;
  board.height = height;
  const pen = board.getContext('2d', { willReadFrequently: true });
  if (!pen) return null;
  let size = 520;
  pen.font = `${weight} ${size}px ${family}`;
  const measured = pen.measureText(code).width || 1;
  size = Math.min(size, (size * width * 0.88) / measured);
  pen.font = `${weight} ${size}px ${family}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#000';
  pen.fillText(code, width / 2, height / 2);
  if (thickness > 0) {
    pen.strokeStyle = '#000';
    pen.lineJoin = 'round';
    pen.lineWidth = size * 0.075 * thickness;
    pen.strokeText(code, width / 2, height / 2);
  }
  const pixels = pen.getImageData(0, 0, width, height).data;
  const filled: number[] = [];
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < 128) continue;
      filled.push(y * width + x);
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (!filled.length) return null;
  return { filled, width, left, right, top, bottom };
};

export const createField = (
  canvas: HTMLCanvasElement,
  host: HTMLElement,
  options: FieldOptions,
  onReady: () => void
): Field | null => {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const pointBuffer = gl.createBuffer();
  const toneBuffer = gl.createBuffer();
  const pointAt = gl.getAttribLocation(program, 'aPoint');
  const toneAt = gl.getAttribLocation(program, 'aTone');
  const viewAt = gl.getUniformLocation(program, 'uView');
  const ratioAt = gl.getUniformLocation(program, 'uRatio');
  const colorAt = gl.getUniformLocation(program, 'uColor');
  const liftAt = gl.getUniformLocation(program, 'uLift');
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const pale = options.theme === 'light';
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const color = rgb(options.accent);
  const lift = color.map(channel => (pale ? channel * 0.7 : channel + (1 - channel) * 0.62)) as [number, number, number];
  gl.uniform3f(colorAt, color[0], color[1], color[2]);
  gl.uniform3f(liftAt, lift[0], lift[1], lift[2]);

  let width = 1;
  let height = 1;
  let ratio = 1;
  let count = 0;
  let homeX = new Float32Array(0);
  let homeY = new Float32Array(0);
  let homeZ = new Float32Array(0);
  let offsetX = new Float32Array(0);
  let offsetY = new Float32Array(0);
  let speedX = new Float32Array(0);
  let speedY = new Float32Array(0);
  let grain = new Float32Array(0);
  let phase = new Float32Array(0);
  let delay = new Float32Array(0);
  let scatterX = new Float32Array(0);
  let scatterY = new Float32Array(0);
  let loose = new Float32Array(0);
  let low = new Float32Array(0);
  let frameLeft = -1;
  let frameRight = 1;
  let frameTop = -1;
  let frameBottom = 1;
  let points = new Float32Array(0);
  let edge = 24;

  let columns = 2;
  let rows = 2;
  let flowX = new Float32Array(0);
  let flowY = new Float32Array(0);
  let nextX = new Float32Array(0);
  let nextY = new Float32Array(0);
  let pressure = new Float32Array(0);
  let spread = new Float32Array(0);
  let energy = 0;

  let frame = 0;
  let last = 0;
  let clock = 0;
  let started = -1;
  let visible = true;
  let disposed = false;
  let pointerX = -9999;
  let pointerY = -9999;
  let pointerSpeedX = 0;
  let pointerSpeedY = 0;
  let pointerTime = 0;
  let presence = 0;
  let inside = false;
  let leanX = 0;
  let leanY = 0;
  let stirred = false;

  const populate = (shape: NonNullable<ReturnType<typeof outline>>) => {
    const boxWidth = shape.right - shape.left;
    const boxHeight = shape.bottom - shape.top;
    const middleX = (shape.left + shape.right) / 2;
    const middleY = (shape.top + shape.bottom) / 2;
    count = Math.round(clamp(((width * height) / (width < 640 ? 30 : 58)) * options.density, 3000, 36000));
    homeX = new Float32Array(count);
    homeY = new Float32Array(count);
    homeZ = new Float32Array(count);
    offsetX = new Float32Array(count);
    offsetY = new Float32Array(count);
    speedX = new Float32Array(count);
    speedY = new Float32Array(count);
    grain = new Float32Array(count);
    phase = new Float32Array(count);
    delay = new Float32Array(count);
    scatterX = new Float32Array(count);
    scatterY = new Float32Array(count);
    loose = new Float32Array(count);
    low = new Float32Array(count);
    points = new Float32Array(count * 4);
    const tones = new Float32Array(count);
    const thin = clamp(options.dissolve, 0, 1);
    const lean = 0.33 * options.tilt;
    const curve = 0.2 * options.tilt;
    let made = 0;
    let guard = 0;
    while (made < count && guard < count * 30) {
      guard += 1;
      const pick = shape.filled[(Math.random() * shape.filled.length) | 0];
      const x = (pick % shape.width) + Math.random();
      const y = Math.floor(pick / shape.width) + Math.random();
      const down = (y - shape.top) / boxHeight;
      if (Math.random() < thin * 0.9 * smoother(0.05, 1, down)) continue;
      const along = (x - middleX) / (boxWidth / 2);
      const offset = (y - middleY) / (boxWidth / 2);
      const angle = lean + curve * along;
      const pathX = Math.abs(curve) > 1e-4 ? (Math.sin(angle) - Math.sin(lean)) / curve : along * Math.cos(lean);
      const pathY = Math.abs(curve) > 1e-4 ? (Math.cos(lean) - Math.cos(angle)) / curve : along * Math.sin(lean);
      homeX[made] = pathX - offset * Math.sin(angle);
      homeY[made] = pathY + offset * Math.cos(angle);
      homeZ[made] = Math.random() * 2 - 1;
      low[made] = down;
      grain[made] = Math.random();
      phase[made] = Math.random() * Math.PI * 2;
      const across = (along + 1) / 2;
      delay[made] = 0.1 + across * 0.55 + Math.random() * 0.5;
      const heading = Math.random() * Math.PI * 2;
      const far = 90 + Math.random() * 360;
      scatterX[made] = Math.cos(heading) * far;
      scatterY[made] = Math.sin(heading) * far * 0.7 + 60;
      loose[made] = Math.random() < thin * (0.06 + 0.34 * smooth(0.4, 1, down)) ? 0.25 + Math.random() * 0.75 : 0;
      tones[made] = Math.pow(Math.random(), 1.7);
      made += 1;
    }
    count = made;
    const restTurn = options.tilt * REST_TURN;
    const restPitch = options.tilt * REST_PITCH;
    frameLeft = Infinity;
    frameRight = -Infinity;
    frameTop = Infinity;
    frameBottom = -Infinity;
    for (let i = 0; i < count; i += 3) {
      const depthAt = -homeX[i] * Math.sin(restTurn);
      const acrossAt = homeX[i] * Math.cos(restTurn);
      const downAt = homeY[i] * Math.cos(restPitch) - depthAt * Math.sin(restPitch);
      const awayAt = homeY[i] * Math.sin(restPitch) + depthAt * Math.cos(restPitch);
      const shrink = FOCAL / (FOCAL + awayAt);
      frameLeft = Math.min(frameLeft, acrossAt * shrink);
      frameRight = Math.max(frameRight, acrossAt * shrink);
      frameTop = Math.min(frameTop, downAt * shrink);
      frameBottom = Math.max(frameBottom, downAt * shrink);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, toneBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, tones.subarray(0, count), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(toneAt);
    gl.vertexAttribPointer(toneAt, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, points.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pointAt);
    gl.vertexAttribPointer(pointAt, 4, gl.FLOAT, false, 0, 0);
  };

  const resize = () => {
    const box = host.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    ratio = Math.min(2, window.devicePixelRatio || 1);
    edge = parseFloat(getComputedStyle(host).paddingLeft) || 24;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(viewAt, width, height);
    gl.uniform1f(ratioAt, ratio);
    columns = clamp(Math.ceil(width / CELL), 8, 96);
    rows = clamp(Math.ceil(height / CELL), 8, 72);
    const cells = columns * rows;
    flowX = new Float32Array(cells);
    flowY = new Float32Array(cells);
    nextX = new Float32Array(cells);
    nextY = new Float32Array(cells);
    pressure = new Float32Array(cells);
    spread = new Float32Array(cells);
    energy = 0;
  };

  const sampleFlow = (field: Float32Array, x: number, y: number) => {
    const gx = clamp((x / width) * columns - 0.5, 0, columns - 1.001);
    const gy = clamp((y / height) * rows - 0.5, 0, rows - 1.001);
    const ix = gx | 0;
    const iy = gy | 0;
    const fx = gx - ix;
    const fy = gy - iy;
    const at = iy * columns + ix;
    return (
      (field[at] * (1 - fx) + field[at + 1] * fx) * (1 - fy) +
      (field[at + columns] * (1 - fx) + field[at + columns + 1] * fx) * fy
    );
  };

  const stir = (elapsed: number) => {
    const cellX = width / columns;
    const cellY = height / rows;
    if (stirred && presence > 0.01) {
      const reach = Math.max(1.5, (70 * options.cursorRadius) / cellX);
      const cx = (pointerX / width) * columns - 0.5;
      const cy = (pointerY / height) * rows - 0.5;
      const from = Math.max(1, Math.floor(cy - reach * 2));
      const to = Math.min(rows - 2, Math.ceil(cy + reach * 2));
      const begin = Math.max(1, Math.floor(cx - reach * 2));
      const end = Math.min(columns - 2, Math.ceil(cx + reach * 2));
      for (let y = from; y <= to; y++) {
        for (let x = begin; x <= end; x++) {
          const dx = (x - cx) / reach;
          const dy = (y - cy) / reach;
          const weight = Math.exp(-(dx * dx + dy * dy)) * Math.min(1, elapsed * 14) * options.cursorForce;
          const at = y * columns + x;
          flowX[at] += (pointerSpeedX - flowX[at]) * weight;
          flowY[at] += (pointerSpeedY - flowY[at]) * weight;
        }
      }
      energy = 1;
    }
    stirred = false;
    if (energy < 0.002) return;

    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const at = y * columns + x;
        const px = (x + 0.5) * cellX - flowX[at] * elapsed;
        const py = (y + 0.5) * cellY - flowY[at] * elapsed;
        nextX[at] = sampleFlow(flowX, px, py);
        nextY[at] = sampleFlow(flowY, px, py);
      }
    }
    let swap = flowX;
    flowX = nextX;
    nextX = swap;
    swap = flowY;
    flowY = nextY;
    nextY = swap;

    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const at = y * columns + x;
        spread[at] = 0.5 * (flowX[at + 1] - flowX[at - 1] + flowY[at + columns] - flowY[at - columns]);
        pressure[at] = 0;
      }
    }
    for (let pass = 0; pass < 10; pass++) {
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < columns - 1; x++) {
          const at = y * columns + x;
          pressure[at] =
            (pressure[at - 1] + pressure[at + 1] + pressure[at - columns] + pressure[at + columns] - spread[at]) * 0.25;
        }
      }
    }
    const fade = Math.exp(-elapsed * 1.7);
    let peak = 0;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const at = y * columns + x;
        flowX[at] = (flowX[at] - 0.5 * (pressure[at + 1] - pressure[at - 1])) * fade;
        flowY[at] = (flowY[at] - 0.5 * (pressure[at + columns] - pressure[at - columns])) * fade;
        const strength = Math.abs(flowX[at]) + Math.abs(flowY[at]);
        if (strength > peak) peak = strength;
      }
    }
    energy = peak / 400;
  };

  const step = (elapsed: number) => {
    const running = !reduce;
    const time = running ? clock : 0;
    const since = started < 0 ? 99 : clock - started;
    const opening = options.intro && running ? since : 99;
    const settle = easeOut(opening / 2.2);
    const turn = options.tilt * (REST_TURN - 0.5 * (1 - settle)) + leanX * 0.1;
    const pitch = options.tilt * (REST_PITCH - 0.24 * (1 - settle)) + leanY * 0.08;
    const cosTurn = Math.cos(turn);
    const sinTurn = Math.sin(turn);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const narrow = width < 640;
    const head = narrow ? edge : edge * 0.5;
    const size = Math.min(
      (width - edge * 2) / (frameRight - frameLeft),
      (narrow ? height * 0.5 : height - head - edge * 0.6) / (frameBottom - frameTop)
    );
    const middleX = edge - size * frameLeft;
    const middleY = head - size * frameTop;
    const dim = clamp(options.dissolve * 1.22, 0, 1);
    const wave = options.depth;
    const sway = options.drift;
    const radius = 84 * options.cursorRadius;
    const push = 3400 * options.cursorForce * presence;
    const active = energy > 0.002;
    const damp = Math.exp(-SETTLE * elapsed);
    const fall = options.dissolve * Math.min(120, height * 0.16);
    const scale = options.particleSize * (narrow ? 0.85 : 1);

    for (let i = 0; i < count; i++) {
      const x1 = homeX[i];
      const y1 = homeY[i];
      const z0 =
        homeZ[i] * 0.045 * wave +
        wave * (0.12 * Math.sin(x1 * 1.5 + time * 0.45) + 0.05 * Math.sin(y1 * 3 - time * 0.33 + x1 * 0.8));
      const x2 = x1 * cosTurn + z0 * sinTurn;
      const z1 = -x1 * sinTurn + z0 * cosTurn;
      const y2 = y1 * cosPitch - z1 * sinPitch;
      const z2 = y1 * sinPitch + z1 * cosPitch;
      const near = FOCAL / (FOCAL + z2);
      let x = middleX + x2 * near * size;
      let y = middleY + y2 * near * size;
      const wobble = sway * (0.5 + grain[i] * 1.6);
      x += Math.cos(time * (0.5 + grain[i]) + phase[i]) * wobble;
      y += Math.sin(time * (0.65 + grain[i] * 0.8) + phase[i] * 1.7) * wobble;

      const faded = dim * smoother(0.02, 1, low[i]);
      let alpha = 1 - faded;
      if (loose[i] > 0) {
        const cycle = (time * 0.07 * (0.6 + loose[i]) + phase[i]) % 1;
        y += cycle * cycle * fall * (0.5 + loose[i]);
        x += Math.sin(cycle * 5 + phase[i] * 3) * 5 * cycle;
        alpha *= (1 - cycle) * (1 - cycle);
      }

      if (running) {
        const pull = SPRING * (0.6 + grain[i] * 0.8);
        let ax = -offsetX[i] * pull;
        let ay = -offsetY[i] * pull;
        const px = x + offsetX[i];
        const py = y + offsetY[i];
        if (active) {
          const carry = FOLLOW * (0.45 + ((phase[i] * 0.159) % 1) * 1.1);
          ax += (sampleFlow(flowX, px, py) - speedX[i]) * carry;
          ay += (sampleFlow(flowY, px, py) - speedY[i]) * carry;
        }
        if (push > 0) {
          const dx = px - pointerX;
          const dy = py - pointerY;
          const far = dx * dx + dy * dy;
          if (far < radius * radius) {
            const length = Math.sqrt(far) + 0.001;
            const force = (1 - length / radius) * (1 - length / radius) * push;
            ax += (dx / length) * force;
            ay += (dy / length) * force;
          }
        }
        speedX[i] = (speedX[i] + ax * elapsed) * damp;
        speedY[i] = (speedY[i] + ay * elapsed) * damp;
        offsetX[i] += speedX[i] * elapsed;
        offsetY[i] += speedY[i] * elapsed;
        x += offsetX[i];
        y += offsetY[i];
      }

      if (opening < 3) {
        const arrive = easeOut((opening - delay[i]) / 1.25);
        const left = 1 - arrive;
        const spin = left * 1.1;
        const cosSpin = Math.cos(spin);
        const sinSpin = Math.sin(spin);
        x += (scatterX[i] * cosSpin - scatterY[i] * sinSpin) * left;
        y += (scatterY[i] * cosSpin + scatterX[i] * sinSpin) * left;
        alpha *= smooth(0, 0.5, arrive);
      }

      const at = i * 4;
      points[at] = x;
      points[at + 1] = y;
      points[at + 2] = (1.5 + grain[i] * grain[i] * 2.2) * Math.pow(near, 1.2) * scale * (1 - faded * 0.3);
      points[at + 3] = alpha * (pale ? 0.95 : 0.92);
    }
  };

  const draw = () => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, points.subarray(0, count * 4));
    gl.drawArrays(gl.POINTS, 0, count);
  };

  const tick = (now: number) => {
    frame = 0;
    if (disposed) return;
    const elapsed = clamp((now - last) / 1000, 0, 0.04);
    last = now;
    clock += elapsed;
    if (started < 0) started = clock;
    presence += ((inside ? 1 : 0) - presence) * Math.min(1, elapsed * 8);
    const idle = now - pointerTime > 90;
    if (idle) {
      pointerSpeedX *= Math.exp(-elapsed * 12);
      pointerSpeedY *= Math.exp(-elapsed * 12);
    }
    const aimX = inside ? clamp((pointerX / width) * 2 - 1, -1, 1) : 0;
    const aimY = inside ? clamp((pointerY / height) * 2 - 1, -1, 1) : 0;
    leanX += (aimX - leanX) * Math.min(1, elapsed * 2.2);
    leanY += (aimY - leanY) * Math.min(1, elapsed * 2.2);
    if (!reduce) stir(elapsed);
    step(elapsed);
    draw();
    if (visible && !reduce) frame = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (frame || disposed) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const onMove = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const gap = event.timeStamp - pointerTime;
    if (inside && gap > 0 && gap < 120) {
      const vx = ((x - pointerX) / gap) * 1000;
      const vy = ((y - pointerY) / gap) * 1000;
      pointerSpeedX = clamp(pointerSpeedX * 0.5 + vx * 0.5, -2600, 2600);
      pointerSpeedY = clamp(pointerSpeedY * 0.5 + vy * 0.5, -2600, 2600);
      stirred = true;
    }
    pointerX = x;
    pointerY = y;
    pointerTime = event.timeStamp;
    inside = true;
  };

  const onLeave = () => {
    inside = false;
  };

  const begin = () => {
    if (disposed) return;
    const shape = outline(options.code, options.fontFamily, options.fontWeight, options.thickness);
    resize();
    if (shape) populate(shape);
    step(0);
    draw();
    if (count) onReady();
    wake();
  };

  let settleTimer = 0;
  const resizer = new ResizeObserver(() => {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      if (disposed) return;
      const before = width * height;
      resize();
      if (Math.abs(width * height - before) / before > 0.25) {
        const shape = outline(options.code, options.fontFamily, options.fontWeight, options.thickness);
        if (shape) populate(shape);
      }
      step(0);
      draw();
    }, 140);
  });
  const watcher = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) wake();
  });
  const onVisibility = () => {
    if (!document.hidden) wake();
  };

  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerdown', onMove);
  host.addEventListener('pointerleave', onLeave);
  host.addEventListener('pointercancel', onLeave);
  document.addEventListener('visibilitychange', onVisibility);

  const fonts = document.fonts;
  const ready = fonts?.load ? fonts.load(`${options.fontWeight} 200px ${options.fontFamily}`, options.code) : null;
  let waited = false;
  let fontTimeout = 0;
  const go = () => {
    if (waited || disposed) return;
    waited = true;
    window.clearTimeout(fontTimeout);
    begin();
    resizer.observe(host);
    watcher.observe(host);
  };
  if (ready) {
    ready.then(go, go);
    fontTimeout = window.setTimeout(go, 700);
  } else go();

  return {
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(fontTimeout);
      window.clearTimeout(settleTimer);
      resizer.disconnect();
      watcher.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerdown', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointercancel', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      gl.deleteBuffer(pointBuffer);
      gl.deleteBuffer(toneBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    }
  };
};
