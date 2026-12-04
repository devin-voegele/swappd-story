// The five particle shapes of the story. Each is generated on the CPU once.

export interface Shapes {
  count: number;
  positions: Float32Array[]; // 5 × vec3
  rand: Float32Array; // seed, size, speed, group (0 = lime side, 1 = silver side)
  shade: Float32Array; // brightness for shape 0, 1, 4 (values above 1.5 mean "paint it lime")
}

const gauss = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-6)) * Math.cos(6.28318 * Math.random());
const spread = (a: number) => (Math.random() - 0.5) * a;

/** Weighted sampling of lit pixels from a canvas. Red/white = normal, pure green = lime accent. */
function pixelSampler(canvas: HTMLCanvasElement, gamma: number) {
  const { width: w, height: h } = canvas;
  const data = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const index: number[] = [];
  const cumulative: number[] = [];
  let total = 0;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const lum = Math.max(r, g, b) / 255;
    if (lum < 0.07) continue;
    const accent = g > 150 && r < 110;
    total += Math.pow(lum, gamma) * (accent ? 2.2 : 1);
    index.push(i);
    cumulative.push(total);
  }
  return () => {
    const target = Math.random() * total;
    let lo = 0, hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const i = index[lo];
    const r = data[i * 4], g = data[i * 4 + 1];
    return {
      x: (i % w) + Math.random(),
      y: Math.floor(i / w) + Math.random(),
      lum: Math.max(r, g) / 255,
      accent: g > 150 && r < 110,
    };
  };
}

function drawClock(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 360;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const setFont = (size: number) => {
    x.font = `900 ${size}px "Anybody Variable", Impact, sans-serif`;
    if ("fontStretch" in x) x.fontStretch = "extra-expanded";
  };
  setFont(300);
  setFont((300 * 1140) / x.measureText("05:00").width);
  x.textBaseline = "middle";
  let cursor = (c.width - x.measureText("05:00").width) / 2;
  for (const [part, colour] of [["05", "#fff"], [":", "#0f0"], ["00", "#fff"]]) {
    x.fillStyle = colour;
    x.fillText(part, cursor, c.height / 2);
    cursor += x.measureText(part).width;
  }
  return c;
}

/** Harpy eagle in profile, drawn as a light map: bright = many particles, black = gap. */
export function drawHarpy(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 740;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const gray = (v: number) => `rgb(${v},${v},${v})`;
  x.fillStyle = "#000";
  x.fillRect(0, 0, 640, 740);
  x.lineCap = "round";
  x.lineJoin = "round";
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stroke = (path: Path2D, colour: string, width: number) => {
    x.strokeStyle = colour;
    x.lineWidth = width;
    x.stroke(path);
  };
  const path = (d: string) => new Path2D(d);

  // wing and back
  for (let i = 0; i < 12; i++) {
    stroke(path(`M ${420 + i * 7} ${478 - i * 5} C ${500 + i * 10} ${500 + i * 4}, ${548 + i * 8} ${590 + i * 6}, ${548 + i * 8} 738`), gray(185 - i * 8), 5.5);
  }

  // pale chest
  for (let row = 0; row < 8; row++) {
    const y = 548 + row * 26;
    const left = 226 - row * 9;
    const right = 430 + row * 12;
    for (let px = left + (row % 2) * 12; px <= right; px += 25) {
      stroke(path(`M ${px - 9} ${y - 10} Q ${px - 2} ${y + 20} ${px + 11} ${y - 6}`), gray(Math.round(225 - row * 16)), 4.5);
    }
  }
  stroke(path("M 226 520 C 190 580, 168 650, 150 738"), gray(200), 4);

  // crest: long dark-cored plumes swept up and back
  const plume = (bx: number, by: number, angle: number, length: number, width: number, bright: number) => {
    x.save();
    x.translate(bx, by);
    x.rotate((angle * Math.PI) / 180);
    const grad = x.createLinearGradient(0, 20, 0, -length);
    grad.addColorStop(0, gray(50));
    grad.addColorStop(1, gray(Math.round(bright * 0.6)));
    const leaf = path(`M 0 24 C ${-width} ${-length * 0.22}, ${-width * 0.75} ${-length * 0.72}, ${width * 0.35} ${-length} C ${width * 0.8} ${-length * 0.68}, ${width} ${-length * 0.25}, 0 24`);
    x.fillStyle = grad;
    x.fill(leaf);
    stroke(leaf, "#000", 8);
    stroke(leaf, gray(bright), 3);
    stroke(path(`M 0 4 Q ${-width * 0.12} ${-length * 0.5} ${width * 0.25} ${-length * 0.9}`), "#fff", 3);
    x.restore();
  };
  plume(320, 214, 4, 92, 19, 170);
  plume(356, 206, 20, 168, 28, 225);
  plume(392, 214, 36, 205, 33, 245);
  plume(424, 236, 54, 178, 30, 220);
  plume(446, 268, 70, 142, 25, 190);
  plume(460, 306, 88, 104, 21, 165);

  // head
  const head = path("M 262 232 C 300 190, 392 182, 442 230 C 486 272, 494 336, 492 384 C 492 424, 508 448, 524 468 C 452 506, 356 512, 262 486 C 262 452, 270 428, 292 402 L 324 356 C 300 320, 280 270, 262 232 Z");
  x.fillStyle = "#000";
  x.fill(head);
  x.fillStyle = gray(62);
  x.fill(head);
  x.save();
  x.clip(head);
  for (let i = 0; i < 620; i++) {
    const px = 255 + rnd() * 280;
    const py = 188 + rnd() * 330;
    const flow = Math.atan2(py - 300, Math.max(60, px - 210)) * 0.75 + (rnd() - 0.5) * 0.25;
    const len = 14 + rnd() * 26;
    stroke(path(`M ${px} ${py} l ${Math.cos(flow) * len} ${Math.sin(flow) * len}`), gray(Math.round(105 + rnd() * 115)), 1.5 + rnd() * 1.8);
  }
  x.restore();
  stroke(path("M 262 232 C 300 190, 392 182, 442 230 C 486 272, 494 336, 492 384 C 492 424, 508 448, 524 468"), gray(235), 5);

  // black collar
  stroke(path("M 238 484 C 330 530, 448 524, 552 466"), "#000", 40);
  stroke(path("M 252 514 C 340 552, 450 544, 540 502"), gray(120), 3);

  // cere
  const cere = path("M 266 232 C 240 228, 214 232, 196 242 C 188 276, 190 316, 200 346 L 322 356 C 306 316, 288 270, 266 232 Z");
  x.fillStyle = "#000";
  x.fill(cere);
  x.fillStyle = gray(130);
  x.fill(cere);
  stroke(cere, gray(220), 3.5);

  // upper mandible with a deep hook
  const upper = path("M 198 240 C 140 238, 92 270, 78 322 C 68 362, 76 400, 100 428 C 102 402, 108 382, 126 372 C 150 362, 176 356, 204 346 C 190 312, 188 272, 198 240 Z");
  stroke(upper, "#000", 14);
  x.fillStyle = gray(58);
  x.fill(upper);
  stroke(upper, "#fff", 6);
  stroke(path("M 190 258 C 138 262, 100 296, 92 346 C 88 370, 90 390, 96 406"), gray(215), 7);
  stroke(path("M 188 288 C 150 292, 126 316, 118 348"), gray(130), 3.5);

  // mouth line and lower mandible
  stroke(path("M 126 374 C 190 362, 262 358, 328 360"), "#000", 12);
  const lower = path("M 128 386 C 180 374, 250 370, 314 372 L 292 402 C 240 414, 168 414, 128 386 Z");
  x.fillStyle = gray(85);
  x.fill(lower);
  stroke(lower, gray(225), 4.5);

  // nostril
  x.fillStyle = "#000";
  x.beginPath();
  x.ellipse(220, 280, 8, 15, 0.55, 0, Math.PI * 2);
  x.fill();
  stroke(path("M 232 266 Q 238 282 222 298"), "#fff", 3);

  // eye socket, iris, pupil
  x.fillStyle = "#000";
  x.beginPath();
  x.ellipse(338, 296, 48, 36, 0.2, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#0f0";
  x.beginPath();
  x.arc(334, 298, 23, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#000";
  x.beginPath();
  x.arc(331, 299, 10.5, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#fff";
  x.beginPath();
  x.arc(325, 292, 5, 0, Math.PI * 2);
  x.fill();
  stroke(path("M 296 312 Q 334 346 384 312"), gray(210), 3.5);

  // heavy brow ridge
  stroke(path("M 268 258 C 306 262, 352 262, 402 292"), "#000", 24);
  stroke(path("M 258 238 C 310 240, 366 246, 428 288"), "#fff", 7);

  return c;
}

/* ───── mountain ───── */
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (px: number, py: number) => {
  const ix = Math.floor(px), iy = Math.floor(py);
  let fx = px - ix, fy = py - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
function terrain(px: number, pz: number): number {
  const peak = (cx: number, cz: number, radius: number, height: number, sharp: number) => {
    const wx = px - cx + (noise(px * 2.4 + 3, pz * 2.4) - 0.5) * 0.42;
    const wz = (pz - cz) * 1.2 + (noise(px * 2.4 + 17, pz * 2.4 + 8) - 0.5) * 0.42;
    // three-sided ridges, like an alpine horn
    const d = (Math.hypot(wx, wz) / radius) * (1 + 0.26 * Math.sin(Math.atan2(wz, wx) * 3 + cx * 2));
    return d >= 1 ? 0 : Math.pow(1 - Math.pow(d, sharp), 1.5) * height;
  };
  const main = peak(0.05, 0, 1.45, 1.55, 0.98);
  const sides = Math.max(peak(-1.05, 0.25, 0.85, 0.75, 0.9), peak(1.1, -0.15, 0.9, 0.92, 0.85));
  const ridge = 1 - Math.abs(noise(px * 3.1 + 5, pz * 3.1) * 2 - 1);
  const h = Math.max(main, sides);
  const fine = 1 - Math.abs(noise(px * 7.5, pz * 7.5 + 2) * 2 - 1);
  return h + ((ridge - 0.5) * 0.34 + (fine - 0.5) * 0.13) * Math.min(1, h * 2.2);
}

/** The terrain formula is expensive, so evaluate it once on a grid and interpolate. */
function heightField() {
  const COLS = 281, ROWS = 169, W = 3.5, D = 2.1;
  const grid = new Float32Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      grid[j * COLS + i] = terrain((i / (COLS - 1) - 0.5) * W, (j / (ROWS - 1) - 0.5) * D);
    }
  }
  return (px: number, pz: number) => {
    const gx = Math.min(COLS - 1.001, (px / W + 0.5) * (COLS - 1));
    const gz = Math.min(ROWS - 1.001, (pz / D + 0.5) * (ROWS - 1));
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const k = j * COLS + i;
    const top = grid[k] + (grid[k + 1] - grid[k]) * fx;
    const bottom = grid[k + COLS] + (grid[k + COLS + 1] - grid[k + COLS]) * fx;
    return top + (bottom - top) * fz;
  };
}

/** Hand the main thread back so the preloader keeps animating. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });

export async function buildShapes(count: number): Promise<Shapes> {
  const positions = Array.from({ length: 5 }, () => new Float32Array(count * 3));
  const rand = new Float32Array(count * 4);
  const shade = new Float32Array(count * 3);
  const [clock, mountain, apart, linked, harpy] = positions;
  const sampleClock = pixelSampler(drawClock(), 1);
  await breathe();
  const sampleHarpy = pixelSampler(drawHarpy(), 1.55);
  await breathe();
  const height = heightField();
  await breathe();

  const put = (target: Float32Array, i: number, px: number, py: number, pz: number) => {
    target[i * 3] = px;
    target[i * 3 + 1] = py;
    target[i * 3 + 2] = pz;
  };

  for (let i = 0; i < count; i++) {
    if (i % 6000 === 5999) await breathe();
    const group = i < count / 2 ? 0 : 1;
    const side = group === 0 ? -1 : 1;
    const dust = Math.random() < 0.07;
    rand[i * 4] = Math.random();
    rand[i * 4 + 1] = 0.55 + Math.pow(Math.random(), 3) * 1.5;
    rand[i * 4 + 2] = 0.4 + Math.random() * 1.4;
    rand[i * 4 + 3] = group;

    if (dust) {
      const px = spread(6), py = spread(4), pz = spread(3);
      for (const shape of positions) put(shape, i, px, py, pz);
      shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = 0.35;
      continue;
    }

    // 0 · 05:00
    const t = sampleClock();
    put(clock, i, (t.x / 1200 - 0.5) * 2.8, (0.5 - t.y / 360) * 0.84, spread(0.14));
    shade[i * 3] = t.accent ? 2 : 1;

    // 1 · mountain, mostly drawn as contour lines
    let px = 0, pz = 0, h = 0, onLine = false;
    const wantLine = Math.random() < 0.68;
    for (let tries = 0; tries < 40; tries++) {
      px = spread(3.5);
      pz = spread(2.1);
      h = height(px, pz);
      const level = h / 0.12;
      onLine = h > 0.04 && Math.abs(level - Math.floor(level) - 0.5) < 0.07;
      if (!wantLine || onLine) break;
    }
    put(mountain, i, px, h - 0.72, pz);
    shade[i * 3 + 1] = onLine ? 1 : 0.28;

    // 2 · two worlds that reach for each other but never touch
    if (Math.random() < 0.09) {
      const reach = Math.pow(Math.random(), 1.4);
      const strand = Math.floor(Math.random() * 4) - 1.5;
      put(apart, i, side * (0.36 - reach * 0.28), strand * 0.16 * (1 - reach * 0.4) + Math.sin(reach * 7 + strand) * 0.05, spread(0.05));
    } else {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * 6.28318;
      const r = Math.random() < 0.85 ? 0.52 + gauss() * 0.012 : Math.cbrt(Math.random()) * 0.5;
      const k = Math.sqrt(1 - u * u) * r;
      put(apart, i, side * 0.92 + Math.cos(a) * k, u * r, Math.sin(a) * k);
    }

    // 3 · two interlocking links
    const a = Math.random() * 6.28318;
    const b = Math.random() * 6.28318;
    const R = 0.84, tube = 0.115 + gauss() * 0.01;
    const radial = R + Math.cos(b) * tube;
    if (group === 0) put(linked, i, -0.42 + Math.cos(a) * radial, Math.sin(a) * radial, Math.sin(b) * tube);
    else put(linked, i, 0.42 + Math.cos(a) * radial, Math.sin(b) * tube, Math.sin(a) * radial);

    // 4 · harpy eagle with a little relief so it can turn its head
    const e = sampleHarpy();
    const nx = (e.x - 330) / 200, ny = (e.y - 330) / 200;
    const dome = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    put(harpy, i, (e.x / 640 - 0.5) * 2.45, (0.5 - e.y / 740) * 2.83, -dome * 0.34 + spread(0.05));
    shade[i * 3 + 2] = e.accent ? 2 : e.lum;
  }

  return { count, positions, rand, shade };
}
