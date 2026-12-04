// One draw call, five shapes. A single progress value (0..4) morphs between them.
import { accent } from "./accent";
import { createProgram, fitCanvas, uniforms } from "./gl";
import { buildShapes } from "./shapes";

const VS = `#version 300 es
in vec3 aP0, aP1, aP2, aP3, aP4;
in vec4 aRand;
in vec3 aShade;
uniform float uProg, uTime, uAspect, uScale, uPx, uIntro, uPush;
uniform vec2 uOffset, uPointer, uTilt;
out vec3 vCol;
out float vAlpha;

uniform vec3 uAccent;
#define LIME uAccent
const vec3 SILVER = vec3(0.80, 0.83, 0.87);
const vec3 BONE = vec3(0.94, 0.93, 0.89);

vec3 yaw(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
vec3 pitch(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }

void shape(int i, out vec3 p, out vec3 col, out float alpha) {
  if (i == 0) {
    p = yaw(aP0, uTilt.x * 0.22 + sin(uTime * 0.3) * 0.05);
    col = aShade.x > 1.5 ? LIME : BONE;
    alpha = min(aShade.x, 1.0) * 0.62;
  } else if (i == 1) {
    p = pitch(yaw(aP1, sin(uTime * 0.13) * 0.55 + uTilt.x * 0.3), 0.3);
    col = mix(SILVER, LIME, smoothstep(0.05, 0.75, aP1.y));
    alpha = aShade.y * 0.5;
  } else if (i == 2) {
    float side = aRand.w < 0.5 ? -1.0 : 1.0;
    vec3 centre = vec3(side * 0.92, 0.0, 0.0);
    vec3 local = aP2 - centre;
    p = length(local) < 0.55 ? centre + yaw(local, uTime * 0.22 * side) : aP2;
    p = yaw(p, sin(uTime * 0.2) * 0.14 + uTilt.x * 0.2) + vec3(0.08, 0.34, 0.0);
    col = aRand.w < 0.5 ? LIME : SILVER;
    alpha = 0.5;
  } else if (i == 3) {
    p = pitch(yaw(aP3, sin(uTime * 0.35) * 0.6 + uTilt.x * 0.4), 0.62 + uTilt.y * 0.2) + vec3(0.06, 0.12, 0.0);
    col = aRand.w < 0.5 ? LIME : SILVER;
    alpha = 0.55;
  } else {
    p = pitch(yaw(aP4, sin(uTime * 0.38) * 0.2 + uTilt.x * 0.36), uTilt.y * 0.14);
    col = aShade.z > 1.5 ? LIME : mix(SILVER * 0.8, vec3(1.0), smoothstep(0.5, 1.0, aShade.z));
    alpha = aShade.z > 1.5 ? 0.95 : 0.2 + aShade.z * 0.6;
  }
}

void main() {
  float t = clamp(uProg, 0.0, 4.0);
  int seg = int(min(floor(t), 3.0));
  float f = clamp((t - float(seg) - aRand.x * 0.3) / 0.7, 0.0, 1.0);
  f = f * f * (3.0 - 2.0 * f);

  vec3 pa, pb, ca, cb;
  float aa, ab;
  shape(seg, pa, ca, aa);
  shape(seg + 1, pb, cb, ab);
  vec3 p = mix(pa, pb, f);
  vCol = mix(ca, cb, f);
  vAlpha = mix(aa, ab, f);

  // particles lift off and swirl while changing shape
  float lift = sin(f * 3.14159);
  p = yaw(p, lift * (aRand.x - 0.5) * 2.4);
  p += vec3(sin(aRand.x * 37.0 + uTime), cos(aRand.x * 51.0 + uTime * 0.7), sin(aRand.x * 23.0 - uTime)) * lift * (0.12 + aRand.y * 0.22);
  p += vec3(sin(uTime * aRand.z + aRand.x * 40.0), cos(uTime * aRand.z * 0.8 + aRand.x * 70.0), 0.0) * 0.007;

  // first arrival: gather from a wide cloud
  vec3 cloud = vec3(sin(aRand.x * 91.0), cos(aRand.x * 53.0 + aRand.y * 7.0), sin(aRand.z * 29.0)) * (2.0 + aRand.y);
  p = mix(cloud, p, clamp(uIntro * 1.4 - aRand.x * 0.4, 0.0, 1.0));

  float z = p.z + 5.0;
  vec2 ndc = p.xy * 2.75 / z;
  ndc.x /= uAspect;
  ndc = ndc * uScale + uOffset;

  // the cursor parts the swarm
  vec2 d = (ndc - uPointer) * vec2(uAspect, 1.0);
  float dist = length(d);
  float push = smoothstep(0.26, 0.0, dist) * uPush;
  ndc += (d / max(dist, 0.001)) * push * 0.1 * (0.4 + aRand.y) / vec2(uAspect, 1.0);
  vCol = mix(vCol, LIME, push * 0.8);

  gl_Position = vec4(ndc, 0.0, 1.0);
  gl_PointSize = aRand.y * uPx * (5.0 / z);
}`;

const FS = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vAlpha;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d) * vAlpha;
  outColor = vec4(vCol * a, a);
}`;

export interface Particles {
  render(time: number, dt: number): void;
  setProgress(p: number): void;
  gather(): void;
}

export async function createParticles(canvas: HTMLCanvasElement, reduced: boolean): Promise<Particles | null> {
  const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  let program: WebGLProgram;
  try {
    program = createProgram(gl, VS, FS);
  } catch (error) {
    console.warn("Particle shader unavailable.", error);
    return null;
  }

  const small = window.innerWidth < 860;
  const shapes = await buildShapes(small ? 46000 : 130000);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attribute = (name: string, data: Float32Array, size: number) => {
    const location = gl.getAttribLocation(program, name);
    if (location < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  };
  shapes.positions.forEach((data, i) => attribute(`aP${i}`, data, 3));
  attribute("aRand", shapes.rand, 4);
  attribute("aShade", shapes.shade, 3);

  const u = uniforms(gl, program, ["uProg", "uTime", "uAspect", "uScale", "uPx", "uIntro", "uPush", "uOffset", "uPointer", "uTilt", "uAccent"] as const);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0, push: 0, target: 0 };
  const stage = canvas.parentElement!;
  stage.addEventListener(
    "pointermove",
    (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.ty = 1 - ((e.clientY - r.top) / r.height) * 2;
      pointer.target = 1;
    },
    { passive: true },
  );
  stage.addEventListener("pointerleave", () => (pointer.target = 0));
  stage.addEventListener("pointerup", (e) => e.pointerType === "touch" && (pointer.target = 0));
  stage.addEventListener("pointercancel", () => (pointer.target = 0));

  let goal = 0;
  let progress = 0;
  let intro = reduced ? 1 : 0;
  let gathering = reduced;

  return {
    setProgress: (p) => (goal = p),
    gather: () => (gathering = true),
    render(time, dt) {
      fitCanvas(canvas, small ? 1.5 : 1.75);
      const ease = (rate: number) => 1 - Math.exp(-rate * dt);
      progress += (goal - progress) * (reduced ? 1 : ease(5));
      if (gathering) intro = Math.min(1, intro + dt * 0.6);
      pointer.x += (pointer.tx - pointer.x) * ease(8);
      pointer.y += (pointer.ty - pointer.y) * ease(8);
      pointer.push += ((reduced ? 0 : pointer.target) - pointer.push) * ease(4);

      const aspect = canvas.width / canvas.height;
      const portrait = canvas.clientWidth < 860;
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const scale = portrait ? Math.min(1, aspect * 1.08) : Math.min(1.08, aspect * 0.64);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.039, 0.043, 0.035, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform3fv(u.uAccent, accent.gl);
      gl.uniform1f(u.uProg, progress);
      gl.uniform1f(u.uTime, reduced ? 0 : time);
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform1f(u.uScale, scale);
      gl.uniform1f(u.uPx, (portrait ? 2.0 : 2.15) * dpr * Math.max(0.75, canvas.clientHeight / 900));
      gl.uniform1f(u.uIntro, intro);
      gl.uniform1f(u.uPush, pointer.push);
      gl.uniform2f(u.uOffset, portrait ? 0 : 0.3, portrait ? 0.25 : 0.04);
      gl.uniform2f(u.uPointer, pointer.x, pointer.y);
      gl.uniform2f(u.uTilt, reduced ? 0 : pointer.x, reduced ? 0 : pointer.y);
      gl.drawArrays(gl.POINTS, 0, shapes.count);
    },
  };
}
