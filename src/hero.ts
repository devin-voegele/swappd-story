// Liquid cursor reveal: the pointer paints into a small mask canvas that fades over time,
// and the shader uses that mask to swap the B&W photo for a lime contour-map version.
import { accent } from "./accent";
import { createProgram, fitCanvas, uniforms } from "./gl";

const VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, 1.0 - p.y);          // y = 0 at the top, like the photo
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uImg, uMask;
uniform vec2 uRes, uImgSize, uShift;
uniform float uTime, uIntro, uScroll;
uniform vec3 uAccent;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  float aspect = uRes.x / uRes.y;
  float imgAspect = uImgSize.x / uImgSize.y;
  vec2 scale = aspect > imgAspect ? vec2(1.0, imgAspect / aspect) : vec2(aspect / imgAspect, 1.0);
  vec2 focus = vec2(0.47, 0.40);
  vec2 uv = vUv * scale + (1.0 - scale) * focus;
  vec2 centre = scale * 0.5 + (1.0 - scale) * focus;
  float zoom = 1.04 + uScroll * 0.16 + (1.0 - uIntro) * 0.22;
  uv = (uv - centre) / zoom + centre + uShift * 0.008;

  vec2 p = vec2(vUv.x * aspect, vUv.y);
  vec2 warp = vec2(fbm(p * 4.0 + uTime * 0.18), fbm(p * 4.0 - uTime * 0.15 + 9.2)) - 0.5;
  float m = texture(uMask, vUv + warp * 0.09).r + (fbm(p * 11.0 + uTime * 0.25) - 0.5) * 0.22;
  float reveal = smoothstep(0.27, 0.31, m);
  float rim = smoothstep(0.19, 0.23, m) * (1.0 - reveal);

  // opening: the whole frame starts as the lime layer and dissolves into the photo
  float cover = smoothstep(-0.015, 0.015, fbm(p * 2.2 + 3.0) - (uIntro * 1.15 - 0.08));
  reveal = max(reveal, cover);

  vec2 liquid = warp * reveal * 0.012;
  float lum = dot(texture(uImg, uv + liquid).rgb, vec3(0.299, 0.587, 0.114));
  vec3 photo = vec3(clamp((lum - 0.5) * 1.08 + 0.47, 0.0, 1.0)) * 0.9;

  vec3 ink = vec3(0.039, 0.043, 0.035);
  vec3 lime = uAccent;
  vec3 duo = mix(ink, lime, smoothstep(0.04, 0.86, lum));
  float v = fbm(p * 2.4 + vec2(uTime * 0.025, -uTime * 0.018)) * 17.0;
  float line = 1.0 - smoothstep(0.0, fwidth(v) * 1.5, abs(fract(v) - 0.5));
  duo = mix(duo, mix(lime, ink, smoothstep(0.2, 0.6, lum)), line * 0.75);

  vec3 col = mix(photo, duo, reveal);
  col = mix(col, lime, rim * 0.85);
  outColor = vec4(col, 1.0);
}`;

export interface Hero {
  render(time: number): void;
  setScroll(p: number): void;
  setIntro(p: number): void;
}

export function createHero(section: HTMLElement, reduced: boolean): Hero | null {
  const canvas = section.querySelector<HTMLCanvasElement>(".hero__gl")!;
  const img = section.querySelector<HTMLImageElement>(".hero__img")!;
  const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
  const mask = document.createElement("canvas");
  const ctx = mask.getContext("2d");
  if (!gl || !ctx) return null;

  let program: WebGLProgram;
  try {
    program = createProgram(gl, VS, FS);
  } catch (error) {
    console.warn("Hero shader unavailable, keeping the photo.", error);
    return null;
  }
  const u = uniforms(gl, program, ["uImg", "uMask", "uRes", "uImgSize", "uShift", "uTime", "uIntro", "uScroll", "uAccent"] as const);

  const makeTexture = (unit: number) => {
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const imgTex = makeTexture(0);
  const maskTex = makeTexture(1);

  let ready = false;
  const upload = () => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, imgTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    ready = true;
  };
  img.decode().then(upload).catch(() => console.warn("Hero image failed to decode."));

  const MASK_W = 280;
  const pointer = { x: 0.5, y: 0.4, px: 0.5, py: 0.4, active: false, last: -10 };
  let scroll = 0;
  let intro = reduced ? 1 : 0;
  let now = 0;

  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    if (!pointer.active) { pointer.px = x; pointer.py = y; }
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
    pointer.last = now;
  };
  section.addEventListener("pointermove", move, { passive: true });
  section.addEventListener("pointerdown", move, { passive: true });
  section.addEventListener("pointerleave", () => (pointer.active = false));

  const stamp = (x: number, y: number, radius: number, strength: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(255,255,255,${strength})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };

  return {
    setScroll: (p) => (scroll = p),
    setIntro: (p) => (intro = p),
    render(time) {
      now = time;
      if (!ready) return;
      fitCanvas(canvas, window.innerWidth < 860 ? 1.25 : 1.5);
      const maskH = Math.max(1, Math.round((MASK_W * canvas.height) / canvas.width));
      if (mask.width !== MASK_W || mask.height !== maskH) {
        mask.width = MASK_W;
        mask.height = maskH;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, MASK_W, maskH);
      }

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(0,0,0,0.045)";
      ctx.fillRect(0, 0, MASK_W, maskH);
      ctx.globalCompositeOperation = "lighter";

      const base = window.innerWidth < 860 ? 52 : 30;
      if (pointer.active) {
        const dx = (pointer.x - pointer.px) * MASK_W;
        const dy = (pointer.y - pointer.py) * maskH;
        const dist = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.ceil(dist / 6));
        const radius = base + Math.min(dist * 0.9, 26);
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          stamp(pointer.px * MASK_W + dx * t, pointer.py * maskH + dy * t, radius, dist > 0.5 ? 0.34 : 0.07);
        }
        pointer.px = pointer.x;
        pointer.py = pointer.y;
      }
      // when nobody is pointing (touch screens, idle mouse) a blob wanders on its own
      if (!reduced && intro >= 1 && time - pointer.last > 3.5) {
        const x = (0.5 + Math.sin(time * 0.53) * 0.3) * MASK_W;
        const y = (0.38 + Math.sin(time * 0.87 + 1.3) * 0.17) * maskH;
        stamp(x, y, base * 0.9, 0.12);
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.uniform1i(u.uImg, 0);
      gl.uniform1i(u.uMask, 1);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform2f(u.uImgSize, img.naturalWidth, img.naturalHeight);
      gl.uniform2f(u.uShift, (pointer.x - 0.5) * 2, (pointer.y - 0.5) * 2);
      gl.uniform1f(u.uTime, reduced ? 0 : time);
      gl.uniform1f(u.uIntro, intro);
      gl.uniform1f(u.uScroll, scroll);
      gl.uniform3fv(u.uAccent, accent.gl);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      section.classList.add("is-gl");
    },
  };
}
