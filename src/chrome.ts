// SWAPPD in polished chrome. The vector letters become a bevelled height field once per size;
// a shader then reflects a studio environment off it, with the light following the pointer.
import { createProgram, fitCanvas, uniforms } from "./gl";

const VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;          // normal.xy, coverage, bevel depth
uniform sampler2D uIds;          // which letter (1-6) owns each pixel
uniform float uTime, uIntro, uAspect;
uniform vec2 uLight, uBand;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// silver studio, read from floor (-1) to ceiling (+1)
float ramp(float y) {
  float c = 0.68;
  c = mix(c, 0.94, smoothstep(-1.00, -0.80, y));
  c = mix(c, 0.30, smoothstep(-0.74, -0.52, y));
  c = mix(c, 0.06, smoothstep(-0.46, -0.30, y));
  c = mix(c, 0.62, smoothstep(-0.28, -0.12, y));
  c = mix(c, 1.00, smoothstep(-0.09, -0.04, y));
  c = mix(c, 0.10, smoothstep(0.00, 0.045, y));
  c = mix(c, 0.34, smoothstep(0.07, 0.20, y));
  c = mix(c, 0.74, smoothstep(0.26, 0.46, y));
  c = mix(c, 1.00, smoothstep(0.52, 0.66, y));
  c = mix(c, 0.80, smoothstep(0.80, 1.00, y));
  return c;
}

bool owns(vec2 at, float letter) { return at.y >= 0.0 && floor(texture(uIds, at).r * 255.0 + 0.5) == letter; }

void main() {
  // Letters rise one after another. Neighbours may overlap sideways (W and A do), so each one
  // is picked out pixel by pixel and moved as a whole.
  vec4 t = vec4(0.0);
  vec2 uv = vUv;
  float shadow = 0.0;
  for (int i = 0; i < 6; i++) {
    float p = clamp(uIntro * 1.6 - float(i) * 0.12, 0.0, 1.0);
    vec2 at = vec2(vUv.x, vUv.y - pow(1.0 - p, 4.0));
    float letter = float(i + 1);
    if (owns(at, letter)) {
      vec4 found = texture(uTex, at);
      if (found.b > t.b) { t = found; uv = at; }
    }
    vec2 down = at - vec2(0.0015, 0.04);
    if (owns(down, letter)) shadow = max(shadow, texture(uTex, down).b * 0.5);
  }
  float a = t.b;
  if (a < 0.002) { outColor = vec4(0.0, 0.0, 0.0, shadow); return; }

  vec3 n = vec3(t.rg, sqrt(max(0.0, 1.0 - dot(t.rg, t.rg))));
  float v = clamp((uv.y - uBand.x) / (uBand.y - uBand.x), 0.0, 1.0);
  float x = uv.x * uAspect;
  // each face is a gently warped sheet, so the horizon bends like it does on real chrome
  float wave = sin(x * 2.3 + uTime * 0.55) * 0.055 + (noise(vec2(x * 1.6 - uTime * 0.16, v * 2.4)) - 0.5) * 0.2;
  vec3 N = normalize(n + vec3(sin(x * 3.1 + uLight.x * 2.0) * 0.14, (0.5 - v) * 0.92 + wave - uLight.y * 0.1, 0.0));
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);

  float y = R.y;
  vec3 col = ramp(y) * mix(vec3(1.05, 0.99, 0.93), vec3(0.93, 0.97, 1.07), smoothstep(-0.35, 0.35, y));
  float sx = R.x + uLight.x * 0.4;
  col += smoothstep(0.12, 0.0, abs(sx - 0.5)) * 0.55;
  col += smoothstep(0.07, 0.0, abs(sx + 0.62)) * 0.45;

  vec3 L = normalize(vec3(uLight.x * 1.1, uLight.y * 0.8 + 0.4, 0.7));
  col += pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 110.0) * 1.15;
  col *= 0.96 + 0.08 * noise(vec2(x * 18.0, uv.y * 460.0));   // brushed grain

  float sweep = uv.x + (v - 0.5) * 0.06 - (fract(uTime * 0.12) * 1.9 - 0.45);
  col += smoothstep(0.045, 0.0, abs(sweep)) * 0.6 + smoothstep(0.008, 0.0, abs(sweep - 0.062)) * 0.55;

  // rounded edge: dark outline, bright catch-light just inside it
  col *= mix(0.5, 1.0, smoothstep(0.0, 0.22, t.a));
  col += smoothstep(0.2, 0.0, abs(t.a - 0.4)) * smoothstep(-0.1, 0.8, n.y + n.x * 0.5) * 0.55;

  col = clamp(col, 0.0, 1.0);
  outColor = vec4(col * a, a + (1.0 - a) * shadow);
}`;

interface Glyph {
  path: Path2D;
  x: number;
  w: number;
}

/** Exact squared distance transform of one line (Felzenszwalb & Huttenlocher). */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    v[++k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Distance from every inside pixel to the outline. */
function distanceInside(alpha: Uint8ClampedArray, w: number, h: number): Float32Array {
  const grid = new Float64Array(w * h);
  // partly covered pixels start at their sub-pixel distance, which removes the stair steps
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i * 4 + 3] / 255;
    grid[i] = a >= 0.999 ? 1e12 : a <= 0.001 ? 0 : Math.max(0, a - 0.3) ** 2;
  }
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (input: Float32Array, stride: number, line: number, count: number, length: number) => {
    const out = new Float32Array(input.length);
    for (let c = 0; c < count; c++) {
      const base = c * line;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += input[base + Math.max(0, Math.min(length - 1, i)) * stride];
      for (let i = 0; i < length; i++) {
        out[base + i * stride] = sum / (2 * r + 1);
        sum += input[base + Math.min(length - 1, i + r + 1) * stride] - input[base + Math.max(0, i - r) * stride];
      }
    }
    return out;
  };
  return pass(pass(src, 1, w, h, w), w, 1, w, h);
}

/** One byte per pixel: the letter that owns it. Real ink first, then a thin margin for soft edges. */
function letterIds(glyphs: Glyph[], edges: [number, number][], scale: number, extra: number, top: number, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  const ids = new Uint8Array(w * h);
  for (const margin of [0, 6]) {
    glyphs.forEach((g, i) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(scale, 0, 0, scale, 2 + i * extra, top);
      ctx.fill(g.path);
      if (margin) {
        ctx.lineWidth = margin / scale;
        ctx.stroke(g.path);
      }
      const x0 = Math.max(0, Math.floor(edges[i][0]) - margin);
      const width = Math.min(w, Math.ceil(edges[i][1]) + margin) - x0;
      const pixels = ctx.getImageData(x0, 0, width, h).data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < width; x++) {
          if (pixels[(y * width + x) * 4 + 3] && !ids[y * w + x0 + x]) ids[y * w + x0 + x] = i + 1;
        }
      }
    });
  }
  return ids;
}

/** Draw the letters at w×h and turn them into normals + coverage + bevel depth. */
function heightMap(glyphs: Glyph[], cap: number, total: number, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  // the canvas is 120% of the box (room for the rise and the shadow)
  const boxH = h / 1.2;
  const scale = Math.min((w - 4) / total, (boxH - 2) / (cap * 1.04));
  const extra = (w - 4 - total * scale) / (glyphs.length - 1); // spread when height-limited
  const top = (h - cap * scale) / 2;
  ctx.fillStyle = "#fff";
  const edges: [number, number][] = [];
  glyphs.forEach((g, i) => {
    const shift = 2 + i * extra;
    ctx.setTransform(scale, 0, 0, scale, shift, top);
    ctx.fill(g.path);
    edges.push([shift + g.x * scale, shift + (g.x + g.w) * scale]);
  });

  const pixels = ctx.getImageData(0, 0, w, h).data;
  const depth = distanceInside(pixels, w, h);
  const bevel = Math.max(3, cap * scale * 0.11);
  const raw = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const t = Math.min(depth[i] / bevel, 1);
    raw[i] = Math.sqrt(1 - (1 - t) * (1 - t));
  }
  const soften = Math.max(1, Math.round(bevel * 0.2));
  const smooth = boxBlur(boxBlur(boxBlur(raw, w, h, soften), w, h, soften), w, h, 1);

  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const hx = ((smooth[y * w + Math.min(w - 1, x + 1)] - smooth[y * w + Math.max(0, x - 1)]) * bevel) / 2;
      const hy = ((smooth[Math.min(h - 1, y + 1) * w + x] - smooth[Math.max(0, y - 1) * w + x]) * bevel) / 2;
      const len = Math.hypot(hx, hy, 1);
      data[i * 4] = -hx / len;
      data[i * 4 + 1] = hy / len; // image y points down, the normal's y points up
      data[i * 4 + 2] = pixels[i * 4 + 3] / 255;
      data[i * 4 + 3] = Math.min(depth[i] / bevel, 1);
    }
  }
  return { data, ids: letterIds(glyphs, edges, scale, extra, top, w, h), band: [top / h, (top + cap * scale) / h] as const };
}

export interface Chrome {
  host: HTMLElement;
  render(time: number): void;
  setIntro(p: number): void;
}

export function createChrome(host: HTMLElement, reduced: boolean): Chrome | null {
  const source = [...document.querySelectorAll<SVGPathElement>("#wm path")];
  if (!source.length) return null;
  const glyphs: Glyph[] = source.map((p) => ({ path: new Path2D(p.getAttribute("d")!), x: Number(p.dataset.x), w: Number(p.dataset.w) }));
  const last = glyphs[glyphs.length - 1];
  const total = last.x + last.w;
  const cap = Number(document.querySelector<SVGSymbolElement>("#wm")!.dataset.cap);

  const canvas = document.createElement("canvas");
  canvas.className = "wordmark__gl";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  let program: WebGLProgram;
  try {
    program = createProgram(gl, VS, FS);
  } catch (error) {
    console.warn("Chrome shader unavailable, keeping the SVG wordmark.", error);
    return null;
  }
  host.appendChild(canvas);
  const u = uniforms(gl, program, ["uTex", "uIds", "uTime", "uIntro", "uAspect", "uLight", "uBand"] as const);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const idTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, idTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  canvas.addEventListener("webglcontextlost", () => host.classList.remove("is-gl"));

  const light = { x: -0.3, y: 0.2, tx: -0.3, ty: 0.2 };
  if (!reduced) {
    addEventListener(
      "pointermove",
      (e) => {
        light.tx = (e.clientX / innerWidth) * 2 - 1;
        light.ty = 1 - (e.clientY / innerHeight) * 2;
      },
      { passive: true },
    );
  }

  let intro = 1;
  let built = "";
  let band: readonly [number, number] = [0.1, 0.9];

  return {
    host,
    setIntro: (p) => (intro = p),
    render(time) {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      fitCanvas(canvas, 2);
      const key = `${canvas.width}x${canvas.height}`;
      if (key !== built) {
        built = key;
        const w = Math.min(canvas.width, 2048);
        const h = Math.max(8, Math.round((canvas.height * w) / canvas.width));
        const map = heightMap(glyphs, cap, total, w, h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, map.data);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, idTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, map.ids);
        band = map.band;
      }
      light.x += (light.tx - light.x) * 0.07;
      light.y += (light.ty - light.y) * 0.07;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uIds, 1);
      gl.uniform1f(u.uTime, reduced ? 2.4 : time);
      gl.uniform1f(u.uIntro, intro);
      gl.uniform1f(u.uAspect, canvas.width / canvas.height);
      gl.uniform2f(u.uLight, light.x, light.y);
      gl.uniform2f(u.uBand, band[0], band[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      host.classList.add("is-gl");
    },
  };
}
