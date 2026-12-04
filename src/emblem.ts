// The SWAPPD mark as a solid chrome object: ray-marched from the same geometry as the line logo
// (two crossed bars, quarter circles top-left and bottom-right), with stacked plates and an orbit.
import { createProgram, fitCanvas, uniforms } from "./gl";

const VS = `#version 300 es
out vec2 vPos;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vPos = p * 2.0 - 1.0;
  gl_Position = vec4(vPos, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vPos;
out vec4 outColor;
uniform mat3 uRot;            // object -> world
uniform float uTime, uAspect, uScale, uPx;

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float sdTri(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

float mark2d(vec2 p) {
  float arms = min(sdSeg(p, vec2(-1.0, 0.0), vec2(1.0, 0.0)), sdSeg(p, vec2(0.0, -1.0), vec2(0.0, 1.0)));
  vec2 q = p.x < p.y ? p : -p;      // the two curved fills are point-symmetric
  float sail = max(sdBox(q - vec2(-0.5, 0.5), vec2(0.5)), 1.0 - length(q - vec2(-1.0, 1.0)));
  float d = min(arms, sail) - 0.085;
  float hole = sdTri(q, vec2(-0.12, 0.12), vec2(-0.34, 0.12), vec2(-0.12, 0.34));
  return max(d, -hole);
}

float slab(float d2, float z, float half_, float r) {
  vec2 w = vec2(d2 + r, abs(z) - half_ + r);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}

float map(vec3 p) {
  float d2 = mark2d(p.xy);
  float top = slab(d2, p.z, 0.05, 0.034);
  float id = clamp(floor(-p.z / 0.074 + 0.5), 1.0, 4.0);
  float plates = slab(d2 + 0.006, p.z + id * 0.074, 0.024, 0.022);
  return min(top, plates);
}

vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float e = 0.0022;
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) +
                   k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}

vec3 studio(vec3 r) {
  float y = r.y;
  float c = 0.03;
  c = mix(c, 0.46, smoothstep(-0.95, -0.5, y));
  c = mix(c, 0.02, smoothstep(-0.48, -0.14, y));
  c = mix(c, 0.80, smoothstep(-0.12, 0.05, y));
  c = mix(c, 0.08, smoothstep(0.06, 0.28, y));
  c = mix(c, 0.52, smoothstep(0.30, 0.66, y));
  c = mix(c, 1.00, smoothstep(0.62, 0.88, y));
  c = mix(c, 0.35, smoothstep(0.88, 1.0, y));
  float turn = sin(uTime * 0.31) * 0.25;
  c += smoothstep(0.16, 0.02, abs(r.x - 0.55 - turn)) * 0.9;
  c += smoothstep(0.07, 0.01, abs(r.x + 0.68 + turn)) * 0.75;
  c += pow(max(dot(r, normalize(vec3(-0.45, 0.7, 0.55))), 0.0), 40.0) * 1.2;
  return c * vec3(1.02, 0.99, 0.955);
}

vec3 shade(vec3 p, vec3 rdObj, vec3 rdWorld) {
  vec3 n = normalAt(p);
  vec3 nw = uRot * n;
  vec3 col = studio(reflect(rdWorld, nw));
  float fresnel = pow(1.0 - max(dot(-rdWorld, nw), 0.0), 3.0);
  col += fresnel * 0.35;
  if (p.z > 0.02 && n.z > 0.6) {
    // brushed face with the logo's hairlines engraved into it
    vec3 curved = studio(reflect(rdWorld, normalize(nw + uRot * vec3(p.x, p.y, 0.0) * 0.55)));
    // brushed metal: broad bands of light that travel across the face, hot spots at the tips
    float band = sin((p.x - p.y) * 2.3 + (p.x + p.y) * 0.7 + uTime * 0.7);
    float tips = smoothstep(0.55, 1.02, max(abs(p.x), abs(p.y)));
    float flare = pow(0.5 + 0.5 * sin(atan(p.y, p.x) * 2.0 - uTime * 0.9), 3.0);
    col = col * 0.45 + curved * 0.3 + 0.08 + pow(0.5 + 0.5 * band, 4.0) * 0.55 + tips * (0.12 + flare * 0.75);
    col *= 0.96 + 0.07 * fract(sin(floor((p.x + p.y) * 210.0) * 91.7) * 43758.5);
    vec2 q = p.x < p.y ? p.xy : -p.xy;
    float cross_ = min(abs(p.x), abs(p.y));
    float arc = (q.x < 0.0 && q.y > 0.0) ? abs(length(q - vec2(-1.0, 1.0)) - 1.095) : 1.0;
    float line = min(cross_, arc);
    col *= mix(0.45, 1.0, smoothstep(0.006, 0.016, line));
    col += smoothstep(0.006, 0.0015, line) * 0.85;
  } else if (n.z < 0.5) {
    col *= 0.75 + 0.25 * smoothstep(-0.34, 0.05, p.z);
  }
  return col;
}

void main() {
  vec3 ro = vec3(0.0, 0.0, 5.2);
  vec3 rd = normalize(vec3(vPos.x * uAspect * uScale, vPos.y * uScale, -5.2));
  mat3 inv = transpose(uRot);
  vec3 o = inv * ro, d = inv * rd;

  // only march inside the object's bounding box
  vec3 lo = vec3(-1.12, -1.12, -0.34), hi = vec3(1.12, 1.12, 0.07);
  vec3 t0 = (lo - o) / d, t1 = (hi - o) / d;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  float near = max(max(tmin.x, tmin.y), tmin.z);
  float far = min(min(tmax.x, tmax.y), tmax.z);

  float hit = -1.0, closest = 1e3, tClosest = 0.0;
  if (far > near) {
    float t = near;
    for (int i = 0; i < 72; i++) {
      float dist = map(o + d * t);
      float pixel = dist / (t * uPx);
      if (pixel < closest) { closest = pixel; tClosest = t; }
      if (dist < 0.0008) { hit = t; break; }
      t += dist * 0.85;
      if (t > far) break;
    }
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float tObj = 1e5;
  if (hit > 0.0) {
    col = shade(o + d * hit, d, rd);
    alpha = 1.0;
    tObj = hit;
  } else if (closest < 1.1) {
    // soft edge instead of jagged silhouette
    col = shade(o + d * tClosest, d, rd);
    alpha = 1.0 - clamp(closest / 1.1, 0.0, 1.0);
    tObj = tClosest;
  }
  col = clamp(col, 0.0, 1.0);
  vec4 result = vec4(col * alpha, alpha);

  // orbit ring, flatter than the object, hidden where the object is in front
  vec3 axis = vec3(0.0, sin(1.22), cos(1.22));
  vec3 centre = vec3(0.0, -0.08, 0.0);
  float tr = dot(centre - ro, axis) / dot(rd, axis);
  if (tr > 0.0) {
    vec3 q = ro + rd * tr - centre;
    float radial = length(q - axis * dot(q, axis));
    float px = tr * uPx / max(abs(dot(rd, axis)), 0.25);
    float off = abs(radial - 1.55);
    float ang = atan(dot(q, vec3(0.0, cos(1.22), -sin(1.22))), q.x);
    float glint = pow(max(cos(ang - uTime * 0.45), 0.0), 160.0) + pow(max(cos(ang - uTime * 0.45 - 3.1416), 0.0), 160.0);
    float ring = smoothstep(px * 1.4, 0.0, off) * (0.34 + glint) + glint * smoothstep(px * 9.0, 0.0, off) * 0.35;
    if (tr < tObj) ring = clamp(ring, 0.0, 1.0); else ring *= 1.0 - alpha;
    result.rgb = result.rgb * (1.0 - ring) + vec3(1.0, 0.97, 0.93) * ring;
    result.a = result.a + (1.0 - result.a) * ring;
  }
  outColor = result;
}`;

export interface Emblem {
  host: HTMLElement;
  render(time: number): void;
}

type Mat3 = number[]; // row-major

const mul = (a: Mat3, b: Mat3): Mat3 => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
const rotX = (a: number): Mat3 => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const rotY = (a: number): Mat3 => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const rotZ = (a: number): Mat3 => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];

export function createEmblem(host: HTMLElement, reduced: boolean): Emblem | null {
  const canvas = document.createElement("canvas");
  canvas.className = "emblem__gl";
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  let program: WebGLProgram;
  try {
    program = createProgram(gl, VS, FS);
  } catch (error) {
    console.warn("Emblem shader unavailable, keeping the line mark.", error);
    return null;
  }
  host.appendChild(canvas);
  canvas.addEventListener("webglcontextlost", () => host.classList.remove("is-gl"));
  const u = uniforms(gl, program, ["uRot", "uTime", "uAspect", "uScale", "uPx"] as const);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!reduced) {
    addEventListener(
      "pointermove",
      (e) => {
        pointer.tx = (e.clientX / innerWidth) * 2 - 1;
        pointer.ty = 1 - (e.clientY / innerHeight) * 2;
      },
      { passive: true },
    );
  }

  return {
    host,
    render(time) {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      fitCanvas(canvas, window.innerWidth < 860 ? 1.6 : 1.75);
      const t = reduced ? 1.2 : time;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;

      // -45° turns the line logo into the upright X of the 3D version
      const spin = -Math.PI / 4 + Math.sin(t * 0.37) * 0.32 + pointer.x * 0.45;
      const m = mul(rotX(-0.82 - pointer.y * 0.28 + Math.sin(t * 0.53) * 0.07), mul(rotY(Math.sin(t * 0.29) * 0.18), rotZ(spin)));
      const aspect = canvas.width / canvas.height;
      const scale = Math.max(0.96, 1.74 / aspect);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      // GLSL wants column-major
      gl.uniformMatrix3fv(u.uRot, false, new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]));
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform1f(u.uScale, scale);
      gl.uniform1f(u.uPx, (2 * scale) / 5.2 / canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      host.classList.add("is-gl");
    },
  };
}
