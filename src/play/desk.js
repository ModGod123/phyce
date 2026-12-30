import * as THREE from 'three'; import { patch, PROP, CABIN } from '../core/materials.js'; import { Craft } from './goods.js'; import { CAST } from './hands.js';

const TAU = Math.PI * 2, rnd = (k) => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** Everything you do with your hands at a table is seen from a hand's breadth away. This is the light, the surfaces and the flower for that distance. */
const S = { uShade: { value: null }, uShadeM: { value: new THREE.Matrix4() }, uShadeK: { value: 0 }, uShadeAt: { value: new THREE.Vector3() } };
export const SHADE = S;
/** How much of the lamp a point sees: sharp where things touch, softer the further the shadow falls. */
export const SHADE_HEAD = /* glsl */ `uniform sampler2D uShade; uniform mat4 uShadeM; uniform float uShadeK; uniform vec3 uShadeAt;
float deskShade(vec3 w, vec3 n){ if (uShadeK < .01) return 1.; vec3 l = uShadeAt - w; float far = length(l), nl = dot(n, l / far); w += n * .0009 * (1.6 - nl); far = distance(uShadeAt, w) - .5; vec4 q = uShadeM * vec4(w, 1.); vec2 p = q.xy / q.w * .5 + .5; if (q.w < 0. || any(lessThan(p, vec2(.005))) || any(greaterThan(p, vec2(.995)))) return 1.;
  float a0 = hash21(gl_FragCoord.xy + .5) * 6.2832, sum = 0., hits = 0.; for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + .5) / 10.) * .03, a = float(i) * 2.39996 + a0, d = texture2D(uShade, p + vec2(cos(a), sin(a)) * r).r; if (d < far - .0011) { sum += d; hits += 1.; } }
  if (hits < .5) return 1.; float wide = clamp((far - sum / hits) * .11, .0011, .024), lit = 0.; for (int i = 0; i < 18; i++) { float r = sqrt((float(i) + .5) / 18.) * wide, a = float(i) * 2.39996 + a0, d = texture2D(uShade, p + vec2(cos(a), sin(a)) * r).r; lit += step(far - .0009 - r * .12, d); }
  return mix(1., lit / 18., uShadeK); }`;
export const SHADED = `{ float dk = deskShade(vWorld0, normalize(vN0)); reflectedLight.directDiffuse *= mix(.34, 1., dk); reflectedLight.directSpecular *= dk; irradiance *= mix(.72, 1., dk); iblIrradiance *= mix(.72, 1., dk); radiance *= mix(.6, 1., dk); }`;
// Surfaces up close: woven cloth, planed wood, turned and scratched metal, glazed china, paper with fibers in it
const CLOSE = /* glsl */ `{ float ly = floor(vMat.x + .5), nr = smoothstep(1.3, .35, length(vWorld1 - cameraPosition)), up2 = abs(vN0.y); vec3 o = vObj; vec2 p = up2 > .6 ? o.xz : vec2(o.x + o.z * .8, o.y);
  if (nr > .01) {
    if (ly == 13.) { vec2 q = p * 1500., c = floor(q / 3.14159); float over = mod(c.x + c.y, 2.), t = over < .5 ? abs(sin(q.x)) : abs(sin(q.y)); diffuseColor.rgb = vCol * mix(1., (.55 + .6 * t) * (.86 + .28 * hash21(c)), nr) * (.9 + .2 * vnoise2(p * 60.)); nTex = (over < .5 ? vec2(cos(q.x), 0.) : vec2(0., cos(q.y))) * .35 * nr; roughT = .95; aoT = 1.; cabT = 0.; }
    else if (ly == 15. || ly == 8.) { vec2 g = vec2(p.x * 6., p.y * 170.); float w = vnoise2(g * vec2(1., .22) + vnoise2(p * vec2(7., 30.)) * 1.6), f = vnoise2(vec2(p.x * 70., p.y * 1900.)), ring = fract(w * 3.2); diffuseColor.rgb = vCol * (.62 + .5 * smoothstep(.0, .75, ring) * (1. - smoothstep(.85, 1., ring) * .6)) * (1. - .3 * nr * step(.72, f)); nTex = vec2(0., f - .5) * .22 * nr; roughT = vMat.y * (.75 + .5 * f); aoT = 1.; cabT = 0.; }
    else if (vMat.z > .4) { float s = vnoise2(vec2(p.x * 40., p.y * 5200.)), s2 = vnoise2(vec2(p.x * 2600. + p.y * 900., p.y * 60.)); roughT = clamp(vMat.y * (.85 + .35 * s) + .1 * smoothstep(.6, .9, vnoise2(p * 130.)), .06, 1.); nTex = vec2(s2 - .5, s - .5) * .035 * nr; diffuseColor.rgb *= .96 + .06 * s; }
    else if (vMat.y < .42) { float s = vnoise2(p * 75.), t = vnoise2(p * 420.); nTex = vec2(vnoise2(p * 90. + 3.) - .5, s - .5) * .05 * nr; roughT = clamp(vMat.y + .16 * smoothstep(.45, .85, s) * t, .04, 1.); }
    else { float a = vnoise2(vec2(p.x * 900., p.y * 220.)), b = vnoise2(vec2(p.x * 170. + p.y * 700., p.y * 900. - p.x * 300.)); diffuseColor.rgb *= 1. + (.13 * (a - .5) + .1 * (b - .5)) * nr; nTex += vec2(a - .5, b - .5) * .12 * nr; }
  }
}`;
export const deskMaterial = () => patch(new THREE.MeshStandardMaterial(), { vertHead: PROP.vertHead, begin: PROP.begin, fragHead: PROP.fragHead + '\n' + SHADE_HEAD, frag: PROP.frag + CLOSE, loose: 1, shine: CABIN + SHADED, uniforms: S, key: 'desk' });
/** Flower: soft light through the leaf, a dusting of frost at the edges, and crystals that wink as you move. hot is how much of it is burning, from the top down. */
export const flowerMaterial = () => {
  const u = { uHot: { value: 0 }, uTop: { value: 1 } }, m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { vertHead: PROP.vertHead + '\nvarying vec3 vBed;', begin: PROP.begin + '\nvBed = position;\n#ifdef USE_INSTANCING\nvBed = (instanceMatrix * vec4(position, 1.)).xyz;\n#endif', fragHead: PROP.fragHead + '\n' + SHADE_HEAD + '\nvarying vec3 vBed; uniform float uHot, uTop;', loose: 1, shine: SHADED, uniforms: { ...S, ...u }, key: 'flower',
    frag: /* glsl */ `{ vec3 o = vBed * 1000., gv = normalize(cameraPosition - vWorld0), gn = normalize(vN0); float nr = smoothstep(1., .3, length(vWorld1 - cameraPosition)), hair = step(vMat.y, .85), n1 = vnoise2(o.xz * 1.1 + o.y * .7), n2 = vnoise2(o.xy * 5.3 + o.z * 4.1), edge = pow(1. - abs(dot(gn, gv)), 2.);
  diffuseColor.rgb = max(vec3(0.), mix(vec3(dot(vCol, vec3(.3, .55, .15))), vCol, 1.35)) * (.72 + .6 * n1) * (.8 + .4 * n2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .72), (1. - hair) * vMat.w * (.02 + .16 * edge + .17 * smoothstep(.55, .92, n2)) * nr);
  vec2 c = floor(o.xz * 6.5 + o.y * 5.1); float h = hash21(c), tw = hash21(c + floor(gv.xz * 23. + gv.y * 11.)); roughT = .82; glowT = vCol * .035 * (1. - hair) + vec3(1., .98, .9) * step(.9, h) * step(.66, tw) * .3 * nr * vMat.w * (1. - hair);
  if (uHot > .01) { float d = smoothstep(uTop - .0065, uTop - .0005, vBed.y), f = vnoise2(o.xz * 1.3 + uTime * .7) * .6 + vnoise2(o.xz * 4. - uTime * 1.9) * .4; float e = smoothstep(.34, .8, f); diffuseColor.rgb *= 1. - .75 * d * uHot; glowT += mix(vec3(.75, .035, .004), vec3(1., .3, .035), e) * d * uHot * (.12 + 1.15 * e); } }` });
  return Object.assign(m, { u });
};
/** One shred of ground flower: a few curled slivers of leaf round a bit of stem, and a crystal or two. About 3 mm across. */
export function flake(seed = 1) {
  const G = new Craft(); G.mid = null;
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + rnd(k + seed), up = -0.2 + rnd(k + seed + 9) * 1.1, l = 0.0011 + rnd(k + seed + 5) * 0.0009, w = l * 0.42, cv = (rnd(k + seed + 7) - 0.3) * 1.9, g = 0.72 + 0.28 * rnd(k + seed + 3); let p = [0, 0, 0], e = up;
    for (let j = 0; j < 4; j++) { const q = [p[0] + Math.cos(a) * Math.cos(e) * l / 4, p[1] + Math.sin(e) * l / 4, p[2] + Math.sin(a) * Math.cos(e) * l / 4], w0 = w * Math.sin(Math.PI * (0.22 + j * 0.19)), w1 = w * (j === 3 ? 0.06 : Math.sin(Math.PI * (0.41 + j * 0.19))), x = -Math.sin(a), z = Math.cos(a); G.set({ color: '#' + new THREE.Color(g, g, g).getHexString(), rough: 0.95, glow: 1 }).quad([p[0] - x * w0, p[1], p[2] - z * w0], [p[0] + x * w0, p[1], p[2] + z * w0], [q[0] + x * w1, q[1], q[2] + z * w1], [q[0] - x * w1, q[1], q[2] - z * w1]); p = q; e += cv / 4; } }
  G.set({ color: '#9a9a9a', rough: 0.95, glow: 0.6 }).sphere(0, 0, 0, 0.00052, 6, 0.8); for (let k = 0; k < 3; k++) G.set({ color: '#ffffff', rough: 0.95, glow: 1 }).sphere((rnd(k + seed + 20) - 0.5) * 0.0016, 0.0003 + rnd(k + seed + 30) * 0.0006, (rnd(k + seed + 40) - 0.5) * 0.0016, 0.00011, 4);
  return G.build();
}
/** A loose handful of flakes in one flower's colors. put(p, size, turn, shade) lays down the next one. */
export class Fluff {
  constructor(n, parent) { const m = (this.mesh = new THREE.InstancedMesh(flake(), flowerMaterial(), n)); m.frustumCulled = false; m.count = 0; this.max = n; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.s = new THREE.Vector3(); this.c = new THREE.Color(); this.dye({ leaf: ['#ffffff'], hair: '#ffffff' }); parent.add(m); }
  dye(S) { this.tones = Array.from({ length: this.max }, (_, k) => new THREE.Color(rnd(k + 77) < 0.06 ? S.hair : S.leaf[Math.floor(rnd(k + 3) * S.leaf.length)]).multiplyScalar(0.8 + 0.45 * rnd(k + 5))); this.stale = true; }
  start() { this.n = 0; } put(p, z = 1, a = 0, char = 0) { const k = this.n; if (k >= this.max) return; this.M.compose(p, this.Q.setFromEuler(this.E.set(rnd(k + 60) * TAU + a, rnd(k + 90) * TAU, rnd(k + 120) * TAU)), this.s.setScalar(z * (0.75 + 0.6 * rnd(k + 150)))); this.mesh.setMatrixAt(k, this.M); this.mesh.setColorAt(k, this.c.copy(this.tones[k]).lerp(ASH[k % 3], char)); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}
const ASH = ['#1b1816', '#6d6862', '#2c2724'].map((c) => new THREE.Color(c));
/** A dried bud: fat calyxes stacked up a stem, each with a curled tip, copper hairs wound between them and small sugar leaves sticking out. */
export function bud(G, S, x, y, z, s, seed = 0, n = 120) {
  const H = s * 2.15, at = (t) => s * (0.46 + 0.5 * Math.sin(Math.min(1, t * 1.2 + 0.08) * Math.PI) - 0.24 * t); G.tb({ color: S.leaf[1 % S.leaf.length], rough: 0.95, glow: 0.3 }, [x, y + s * 0.1, z], [x, y + H * 0.78, z], s * 0.6, s * 0.28, 12);
  for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, a = k * 2.39996 + seed, r = at(t) * (0.9 + 0.14 * rnd(k + seed)), h = y + s * 0.12 + t * H * 0.84, up = 0.25 + t * 1.6, l = s * (0.3 + 0.13 * rnd(k + seed + 4)), q = Math.hypot(1, up), o = [Math.cos(a) / q, up / q, Math.sin(a) / q], b = [x + Math.cos(a) * r * 0.66, h, z + Math.sin(a) * r * 0.66], P = (u) => b.map((v, i) => v + o[i] * l * u + (i === 1 ? l * 0.22 * u * u : 0)), c = S.leaf[(k * 3 + seed) % S.leaf.length], R = [0.09, 0.2, 0.185, 0.1, 0.012];
    for (let j = 0; j < 4; j++) G.set({ color: c, rough: 0.92, glow: 1 }).tube(P(j / 4), P((j + 1) / 4), s * R[j], s * R[j + 1], 8, false);
    if (k % 3 === 1) { let p = P(0.6), e = a + 0.7; for (let j = 0; j < 4; j++) { e += 0.5 + rnd(k + j) * 0.7; const v = [p[0] + Math.cos(e) * s * 0.09, p[1] + s * (0.07 - j * 0.02), p[2] + Math.sin(e) * s * 0.09]; G.tb({ color: S.hair, rough: 0.7 }, p, v, s * (0.017 - j * 0.003), s * (0.014 - j * 0.003), 5); p = v; } }
    if (k % 8 === 3) { const w = s * 0.085, X = -Math.sin(a) * w, Z = Math.cos(a) * w, m = [b[0] + Math.cos(a) * s * 0.36, b[1] + s * 0.14, b[2] + Math.sin(a) * s * 0.36], e = [b[0] + Math.cos(a) * s * 0.66, b[1] + s * 0.1, b[2] + Math.sin(a) * s * 0.66]; G.set({ color: S.leaf[(k + 2) % S.leaf.length], rough: 0.9, glow: 0.7 }).quad([b[0] - X, b[1], b[2] - Z], [b[0] + X, b[1], b[2] + Z], [m[0] + X * 0.8, m[1], m[2] + Z * 0.8], [m[0] - X * 0.8, m[1], m[2] - Z * 0.8]).quad([m[0] - X * 0.8, m[1], m[2] - Z * 0.8], [m[0] + X * 0.8, m[1], m[2] + Z * 0.8], e, e); } }
}
/** Shadows from the lamp over the table, drawn from the lamp's side each frame while you work there. */
export class Lamp {
  constructor() { this.rt = new THREE.WebGLRenderTarget(1536, 1536, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.cam = new THREE.PerspectiveCamera(62, 1, 0.06, 1.6); const at = S.uShadeAt, body = (head, begin) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uShadeAt: at }, vertexShader: `${head}\nvarying vec3 vW; void main(){ vec3 transformed = position; ${begin} vec4 p = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\np = modelMatrix * p; vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: 'uniform vec3 uShadeAt; varying vec3 vW; void main(){ gl_FragColor = vec4(distance(uShadeAt, vW) - .5, 0., 0., 1.); }' }); this.solid = body('', ''); this.arm = body(...CAST); this.arm.uniforms.uArm = { value: [] }; S.uShade.value = this.rt.texture; }
  /** at: the lamp; look: the middle of the table; both in the world. roots hold what casts, arms the two hands. */
  draw(r, at, look, roots, arms, fov) {
    const C = this.cam; if (C.fov !== fov) { C.fov = fov; C.updateProjectionMatrix(); } C.position.copy(at); C.lookAt(look); C.updateMatrixWorld(); S.uShadeAt.value.copy(at); S.uShadeM.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); const rt = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.shadowMap.autoUpdate, was = [], keep = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(this.rt); r.setClearColor(new THREE.Color(9, 9, 9), 1); r.clear();
    for (const o of roots) o.traverse((m) => { if (m.isMesh) { was.push([m, m.material, m.visible]); if (m.material.transparent || m.material.uniforms || m.userData.flat) m.visible = false; else m.material = this.solid; } }); for (const o of roots) if (o.visible) r.render(o, C);
    for (const a of arms) if (a.mesh.visible) { was.push([a.mesh, a.mesh.material, true]); this.arm.uniforms.uArm.value = a.u; this.arm.uniformsNeedUpdate = true; a.mesh.material = this.arm; r.render(a.mesh, C); }
    for (const [m, mat, v] of was) { m.material = mat; m.visible = v; } r.setRenderTarget(rt); r.setClearColor(cc, ca); r.autoClear = keep; r.shadowMap.autoUpdate = auto; S.uShadeK.value = 1;
  }
}
