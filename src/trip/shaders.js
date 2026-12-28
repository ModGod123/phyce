import { COMMON, INKS } from '../core/glsl.js';
import { PALETTES } from './palettes.js';
import { byStage } from './effects.js';

const inks = INKS.replace('__ROWS__', String(PALETTES.length));
const block = (e, i, amount) => `
  { // ${e.name}
    vec4 A = fA[${i}], B = fB[${i}], C = fC[${i}], D = fD[${i}];
    float I = A.x * ${amount}, t = A.y, S = A.z, F = A.w, seed = B.z; vec2 dir = B.xy;
    if (I > .0005) {${e.glsl}
    }
  }`;
const arrays = (n) => `uniform vec4 fA[${n}], fB[${n}], fC[${n}], fD[${n}];\n`;

// ── World stage: one function, called from every material's vertex shader. All effects stay compiled in, because
// recompiling every material on a toggle would stall the game. A switched-off effect costs one comparison.
export function worldWarpGLSL() {
  const list = byStage('world');
  const body = (shadow) => list.map((e, i) => (!!e.shadow !== shadow ? '' : `
  if (wA[${i}].x > .0005) { // ${e.name}
    float I = wA[${i}].x * mask, t = wA[${i}].y, S = wA[${i}].z, F = wA[${i}].w, seed = wB[${i}].z; vec2 dir = wB[${i}].xy;${e.glsl}
  }`)).join('');
  return `
uniform vec4 wA[${list.length}], wB[${list.length}];
uniform vec3 uFocus; uniform float uFront, uWarpOn, uSafe, uLoose;
vec3 tripWarp(vec3 o, vec3 org){
  vec3 p = o; if (uWarpOn < .5) return p;
  vec2 fq = o.xz - uFocus.xz; float dist = length(fq);
  float far = smoothstep(uSafe, uSafe * 4. + 14., dist), mask = smoothstep(uFront, uFront - 40., dist);
  ${body(false)}
  return p;
}
vec3 tripShadow(vec3 s){
  if (uWarpOn < .5) return s; float mask = 1., dist = length(s.xz - uFocus.xz), far = 1.;
  ${body(true)}
  return s;
}
`;
}

// ── Surface stage: runs on the lit HDR picture, with world position rebuilt from depth.
export function surfaceFrag(list, iter) {
  const run = (warp) => list.map((e, i) => (!!e.warp === warp ? block(e, i, 'mask') : '')).join('');
  return `
#define ITER ${iter}
varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform mat4 uInvVP; uniform vec3 uCam, uFocus; uniform vec2 uPx;
uniform float uPxAngle, uNight, uWet, uFogAmt, uFront, uTime;
${arrays(Math.max(1, list.length))}${COMMON}${inks}
vec3 tex(vec2 u){ return texture2D(tColor, clamp(u, .0005, .9995)).rgb; }
vec3 wposAt(vec2 u){ vec4 q = uInvVP * vec4(vec3(u, texture2D(tDepth, u).x) * 2. - 1., 1.); return q.xyz / q.w; }
float ln(float d, float w, float aa){ aa = max(aa, 1e-4); return (1. - smoothstep(w, w + aa * 1.6, abs(d))) * clamp(w * 2.5 / aa, 0., 1.); }
void main(){
  vec2 suv = vUv; float zb = texture2D(tDepth, vUv).x; bool sky = zb > .99999;
  vec3 wp = wposAt(vUv), rd = normalize(wp - uCam); if (sky) wp = uCam + rd * 420.; float dist = sky ? 900. : length(wp - uCam);
  // Normal from depth: use the closer neighbour on each axis so edges stay clean.
  vec3 l = wposAt(vUv - vec2(uPx.x, 0.)), r = wposAt(vUv + vec2(uPx.x, 0.)), b = wposAt(vUv - vec2(0., uPx.y)), u = wposAt(vUv + vec2(0., uPx.y));
  vec3 dx = length(l - wp) < length(r - wp) ? wp - l : r - wp, dy = length(b - wp) < length(u - wp) ? wp - b : u - wp;
  vec3 n = normalize(cross(dx, dy) + 1e-9); vec3 an = abs(n);
  vec2 sp = an.y > .6 ? wp.xz : (an.x > an.z ? wp.zy : wp.xy);
  if (sky) { sp = rd.xz / (abs(rd.y) + .22) * 26. + 300.; n = -rd; }
  // Rain drags patterns down the walls; fog softens them.
  if (uWet > .01 && an.y < .6 && !sky) sp.y += uWet * .5 * vnoise2(vec2(sp.x * 1.7, sp.y * .12 + uTime * .5));
  float px = dist * uPxAngle / max(.12, sky ? 1. : abs(dot(n, rd)));
  float near = mix(.3, 1., smoothstep(2., 11., dist)), mask = smoothstep(uFront, uFront - 60., sky ? 420. : dist), night = uNight;
  ${run(true)}
  vec3 col = tex(suv); float lum0 = lum(col);
  // By day patterns are painted on and lit by the sun; at night they carry their own light.
  float inkLight = mix(lum0 * 1.7 + .05, .5 + .15 * uWet, mix(.3, .88, night)) * mix(1., .72, uFogAmt * smoothstep(20., 160., dist));
  #define detail(size) smoothstep(size * .95, size * .25, px)
  #define INK(c, a) col = lay(col, (c) * inkLight, clamp((a) * I, 0., 1.), D.w)
  ${run(false)}
  gl_FragColor = vec4(max(col, 0.), 1.);
}`;
}

// ── Screen stage: warps the finished picture, then recolours it.
export function screenFrag(list) {
  const run = (color) => list.map((e, i) => (!!e.color === color ? block(e, i, 'uFrontK') : '')).join('');
  return `#define DISPLAY_SPACE
varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 asp; uniform vec3 uMove; uniform float uFrontK, uNear, uFar;
${arrays(Math.max(1, list.length))}${COMMON}${inks}
vec2 mirror(vec2 u){ return abs(mod(u + 1., 2.) - 1.); }
void main(){
  vec2 uv = vUv, split = vec2(0.);
  ${run(false)}
  uv = mirror(uv); float zb = texture2D(tDepth, uv).x, depth = min(uNear * uFar / (uFar - zb * (uFar - uNear)), 300.);
  vec3 col = texture2D(tColor, uv).rgb;
  if (dot(split, split) > 1e-9) { col.r = texture2D(tColor, mirror(uv + split)).r; col.b = texture2D(tColor, mirror(uv - split)).b; }
  ${run(true)}
  gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;
}

// ── Time stage: mixes in earlier frames.
export function timeFrag(list) {
  return `#define DISPLAY_SPACE
varying vec2 vUv; uniform sampler2D tColor, prev, slowTex, e0, e1, e2, e3; uniform vec2 asp; uniform float uFrontK, uDt;
${arrays(Math.max(1, list.length))}${COMMON}${inks}
vec3 tex(sampler2D s, vec2 u){ return texture2D(s, clamp(u, .001, .999)).rgb; }
vec3 echo(int i, vec2 u){ return i == 0 ? tex(e0, u) : i == 1 ? tex(e1, u) : i == 2 ? tex(e2, u) : tex(e3, u); }
void main(){
  vec2 uv = vUv; vec3 col = texture2D(tColor, uv).rgb;
  ${list.map((e, i) => block(e, i, 'uFrontK')).join('')}
  gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;
}
