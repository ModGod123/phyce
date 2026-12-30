import * as THREE from 'three';
import { patch, FILL } from '../core/materials.js';
import { SHADE, SHADE_HEAD, SHADED } from './desk.js';
import { BUMP } from '../world/cast.js';
import { frameQuat } from '../world/anim.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
// Finger bends in radians, knuckle to tip, for index, middle, ring and little finger; thumb = [across, bend, bend]; fan spreads the fingers.
export const HANDS = {
  open: { f: [[0.1, 0.12, 0.08], [0.1, 0.14, 0.1], [0.14, 0.18, 0.12], [0.16, 0.2, 0.14]], t: [0, 0.05, 0.05], fan: 0.4 },
  rest: { f: [[0.3, 0.4, 0.25], [0.42, 0.5, 0.3], [0.5, 0.56, 0.35], [0.56, 0.6, 0.35]], t: [0.25, 0.2, 0.2], fan: 0 },
  fist: { f: [[1.35, 1.65, 0.9], [1.4, 1.7, 0.95], [1.42, 1.7, 0.95], [1.4, 1.65, 0.95]], t: [0.75, 1.0, 1.05], fan: -0.3 },
  trigger: { f: [[0.24, 0.51, 0.26], [1.08, 0.63, 0.58], [1.2, 0.5, 0.4], [1.3, 1.2, 0.6]], t: [0.1, 0.16, 0.16], fan: -0.06 },
  squeeze: { f: [[0.27, 0.66, 0.36], [1.1, 0.65, 0.6], [1.22, 0.52, 0.42], [1.32, 1.22, 0.62]], t: [0.12, 0.2, 0.2], fan: -0.06 },
  support: { f: [[1.5, 0.95, 0.4], [1.5, 1.4, 0.3], [1.5, 1.5, 0.3], [1.38, 1.3, 0.6]], t: [-0.3, 0.17, 0.4], fan: 0.4 },
  wrap: { f: [[0.85, 1.15, 0.65], [0.92, 1.2, 0.68], [0.98, 1.2, 0.7], [1.0, 1.15, 0.7]], t: [0.8, 0.2, 0.25], fan: -0.1 },
  cup: { f: [[0.55, 0.8, 0.4], [0.58, 0.85, 0.42], [0.6, 0.85, 0.45], [0.6, 0.8, 0.45]], t: [0.2, 0.15, 0.2], fan: 0 },
  pinch: { f: [[0.82, 0.72, 0.3], [0.95, 0.95, 0.45], [1.05, 1.15, 0.6], [1.1, 1.2, 0.65]], t: [0.62, 0.35, 0.3], fan: -0.1 },
  cig: { f: [[0.5, 0.42, 0.2], [0.55, 0.45, 0.22], [0.85, 0.95, 0.5], [0.95, 1.05, 0.55]], t: [0.3, 0.25, 0.3], fan: 0.12 },
  wheel: { f: [[1.0, 1.15, 0.6], [1.05, 1.2, 0.65], [1.08, 1.2, 0.68], [1.05, 1.15, 0.65]], t: [0.75, 0.4, 0.4], fan: -0.1 },
  palm: { f: [[0.18, 0.25, 0.15], [0.2, 0.28, 0.16], [0.24, 0.3, 0.18], [0.28, 0.34, 0.2]], t: [0.1, 0.1, 0.1], fan: 0.15 },
};
const VERT = 'attribute vec4 aBoneI, aBoneW; attribute float aKind; uniform vec4 uArm[51]; varying float vKind; varying vec2 vPuv;';
const SKIN = 'vec4 r0 = vec4(0.), r1 = vec4(0.), r2 = vec4(0.); for (int k = 0; k < 4; k++) { float w = aBoneW[k]; int c = int(aBoneI[k] + .5) * 3; r0 += w * uArm[c]; r1 += w * uArm[c + 1]; r2 += w * uArm[c + 2]; } vec4 q = vec4(position, 1.); transformed = vec3(dot(r0, q), dot(r1, q), dot(r2, q));';
const BEGIN = /* glsl */`
{ ${SKIN}
  vec3 rn = normalMatrix * vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)); transformedNormal = rn; vNormal = normalize(rn); vKind = aKind; vPuv = uv; }`;
/** The same arm for the lamp over a table, which only wants to know where it is. */
export const CAST = [VERT, `{ ${SKIN} }`];
const FRAG = /* glsl */`{ vec4 t = texture2D(uTex, vPuv); diffuseColor.rgb = vKind > .5 ? mix(t.rgb, uDye * (t.rgb / .305), smoothstep(.9, .7, t.a)) : mix(vec3(dot(t.rgb, vec3(.3, .5, .2))), t.rgb, .78) * vec3(1., .98, .97); float nail = smoothstep(.62, .8, dot(t.rgb, vec3(.33))) * step(vKind, .5); roughT = vKind > .5 ? .88 : mix(.5, .32, nail); glowT += diffuseColor.rgb * uFill * (vKind > .5 ? vec3(1.) : vec3(1.35, .95, .85)); }`;

/** One first-person arm. Rest pose: wrist at the origin, fingers along -z, palm facing the body's middle, thumb up. */
export class Arm {
  constructor(src, left, parent) {
    const m = left ? -1 : 1, F = 17, n = src.v, g = new THREE.BufferGeometry(), S = src.verts, take = (o, s, f = (x) => x) => { const a = new Float32Array(n * s); for (let k = 0; k < n; k++) for (let i = 0; i < s; i++) a[k * s + i] = f(S[k * F + o + i], i); return new THREE.BufferAttribute(a, s); }, flip = (x, i) => (i ? x : x * m);
    g.setAttribute('position', take(0, 3, flip)); g.setAttribute('normal', take(3, 3, flip)); g.setAttribute('uv', take(6, 2)); g.setAttribute('aKind', take(8, 1)); g.setAttribute('aBoneI', take(9, 4)); g.setAttribute('aBoneW', take(13, 4)); { const K = g.attributes.aKind.array, I = g.attributes.aBoneI.array, W = g.attributes.aBoneW.array; for (let k = 0; k < n; k++) if (K[k] > 0.5) { I.fill(0, k * 4, k * 4 + 4); W.fill(0, k * 4, k * 4 + 4); W[k * 4] = 1; const Z = g.attributes.position.array; Z[k * 3 + 2] = Math.max(Z[k * 3 + 2], 0.022); } } const ix = new Uint32Array(src.index); if (left) for (let k = 0; k < ix.length; k += 3) { const t = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = t; } g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.u = Array.from({ length: 51 }, () => new THREE.Vector4()); this.dye = { value: new THREE.Color('#5b6672') }; const mat = patch(new THREE.MeshStandardMaterial(), { key: 'arm', loose: 1, vertHead: VERT, begin: BEGIN, fragHead: 'uniform sampler2D uTex, uTexN; uniform vec3 uDye; uniform float uFill; varying float vKind; varying vec2 vPuv;' + SHADE_HEAD, shine: SHADED, frag: FRAG, sss: ['skin', 'vKind < .5'], normal: BUMP('texture2D(uTexN, vPuv)', 'vPuv', '.3'), uniforms: { ...SHADE, uArm: { value: this.u }, uTex: { value: src.map }, uTexN: { value: src.bump }, uDye: this.dye, uFill: FILL } });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false; parent.add(this.mesh); this.m = m; this.J = src.joints.map(([x, y, z]) => V(x * m, y, z)); this.tips = src.tips.map(([x, y, z]) => V(x * m, y, z)); this.cur = structuredClone(HANDS.rest); this.pos = V(); this.quat = Q();
    // Bend axis of every finger joint, from the direction of the bone that follows it.
    const palm = V(-m, 0, 0); this.ax = []; for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) { const a = this.J[2 + f * 3 + k], b = k < 2 ? this.J[3 + f * 3 + k] : this.tips[f], d = b.clone().sub(a).normalize(); this.ax.push(f ? d.clone().cross(palm).normalize() : d.clone().cross(k ? V(-m * 0.55, -0.8, -0.25) : V(m * 0.35, -0.45, -1)).normalize()); } this.fanAx = palm; this.elbow = this.J[0].clone(); this.len = this.elbow.length();
  }
  /** Eases the fingers towards a named grip. */
  grip(name, dt, rate = 16) { const to = HANDS[name], k = dt ? Math.min(1, dt * rate) : 1, c = this.cur; for (let f = 0; f < 4; f++) for (let i = 0; i < 3; i++) c.f[f][i] += (to.f[f][i] - c.f[f][i]) * k; for (let i = 0; i < 3; i++) c.t[i] += (to.t[i] - c.t[i]) * k; c.fan += (to.fan - c.fan) * k; }
  /** Puts the wrist at pos/quat and points the forearm at `elbow`, all in the parent's space. */
  place(pos, quat, elbow) {
    this.pos.copy(pos); this.quat.copy(quat); this.mesh.visible = true; const J = this.J, put = (b, p, q) => { const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, j = J[b], t = [p.x, p.y, p.z]; for (let r = 0; r < 3; r++) this.u[b * 3 + r].set(e[r], e[4 + r], e[8 + r], t[r] - e[r] * j.x - e[4 + r] * j.y - e[8 + r] * j.z); };
    const d0 = J[0].clone().negate().normalize(), d1 = pos.clone().sub(elbow).normalize(), up = V(0, 1, 0).applyQuaternion(quat), fq = Q().fromArray(frameQuat(d0.toArray(), [0, 1, 0], d1.toArray(), up.toArray())); put(0, pos.clone().addScaledVector(d1, -this.len), fq); put(1, pos, quat);
    for (let f = 0; f < 5; f++) { let P = pos.clone().add(J[2 + f * 3].clone().applyQuaternion(quat)), q = quat.clone(); for (let k = 0; k < 3; k++) { const b = 2 + f * 3 + k, a = f ? this.cur.f[f - 1][k] : this.cur.t[k]; if (k) P = P.add(J[b].clone().sub(J[b - 1]).applyQuaternion(q)); if (f && !k) q.multiply(Q().setFromAxisAngle(this.fanAx, this.cur.fan * [0.16, 0.03, -0.1, -0.2][f - 1] * -this.m)); q.multiply(Q().setFromAxisAngle(this.ax[f * 3 + k], a * (f ? this.m * this.m : 1))); put(b, P, q); if (k === 2) (this.tipAt ||= [])[f] = this.tips[f].clone().sub(J[b]).applyQuaternion(q).add(P); } }
  }
  hide() { this.mesh.visible = false; }
}
