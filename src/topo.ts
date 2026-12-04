// Slow-moving topographic contour lines (marching squares). The cursor raises a hill.
import { accent } from "./accent";

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function noise(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = smooth(x - ix), fy = smooth(y - iy), fz = smooth(z - iz);
  const plane = (k: number) =>
    lerp(lerp(hash(ix, iy, k), hash(ix + 1, iy, k), fx), lerp(hash(ix, iy + 1, k), hash(ix + 1, iy + 1, k), fx), fy);
  return lerp(plane(iz), plane(iz + 1), fz);
}

export interface Topo {
  canvas: HTMLCanvasElement;
  render(time: number): void;
}

export function createTopo(canvas: HTMLCanvasElement): Topo {
  const ctx = canvas.getContext("2d")!;
  const light = canvas.dataset.topo === "light";
  const pointer = { x: -9999, y: -9999 };
  const host = canvas.parentElement!;
  host.addEventListener(
    "pointermove",
    (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    },
    { passive: true },
  );
  host.addEventListener("pointerleave", () => (pointer.x = pointer.y = -9999));

  let last = -1;
  let drawn = -1;
  const CELL = 22;
  const LEVELS = 9;

  return {
    canvas,
    render(time) {
      if (time - last < 1 / 24 && drawn === accent.version) return;
      last = time;
      drawn = accent.version;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);

      const cols = Math.ceil(w / CELL) + 1;
      const rows = Math.ceil(h / CELL) + 1;
      const field = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = i * CELL, y = j * CELL;
          let v = noise(x / 330, y / 330, time * 0.07) + noise(x / 140, y / 140, time * 0.05 + 9) * 0.28;
          const dx = x - pointer.x, dy = y - pointer.y;
          v += Math.exp(-(dx * dx + dy * dy) / 26000) * 0.42;
          field[j * cols + i] = v;
        }
      }

      ctx.strokeStyle = light ? "rgba(10,11,9,0.085)" : `rgba(${accent.css},0.095)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let l = 1; l <= LEVELS; l++) {
        const iso = (l / (LEVELS + 1)) * 1.35;
        for (let j = 0; j < rows - 1; j++) {
          for (let i = 0; i < cols - 1; i++) {
            const a = field[j * cols + i], b = field[j * cols + i + 1];
            const c = field[(j + 1) * cols + i + 1], d = field[(j + 1) * cols + i];
            const code = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
            if (code === 0 || code === 15) continue;
            const x = i * CELL, y = j * CELL;
            const points: number[][] = [];
            if (a > iso !== b > iso) points.push([x + CELL * ((iso - a) / (b - a)), y]);
            if (b > iso !== c > iso) points.push([x + CELL, y + CELL * ((iso - b) / (c - b))]);
            if (d > iso !== c > iso) points.push([x + CELL * ((iso - d) / (c - d)), y + CELL]);
            if (a > iso !== d > iso) points.push([x, y + CELL * ((iso - a) / (d - a))]);
            for (let k = 0; k + 1 < points.length; k += 2) {
              ctx.moveTo(points[k][0], points[k][1]);
              ctx.lineTo(points[k + 1][0], points[k + 1][1]);
            }
          }
        }
      }
      ctx.stroke();
    },
  };
}
