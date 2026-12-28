import * as THREE from 'three';
import { Geo, L, rng } from '../core/geo.js';
import { patch, depthTwin } from '../core/materials.js';
import { signal, inPark, KERB } from './city.js';

// Bones: 0 body, 1/2 left leg upper/lower, 3/4 right leg, 5/6 left arm, 7/8 right arm. The walk cycle runs entirely on the GPU.
function humanGeometry(variant) {
  const G = new Geo(), bones = []; const part = (bone, tone, fn) => { const n0 = G.count; G.set({ rough: tone === 0 ? 0.55 : 0.85, layer: tone }); fn(); for (let i = n0; i < G.count; i++) bones.push(bone); };
  const ell = (y, rx, rz, x = 0, z = 0, n = 12, sq = 0.82) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.pow(Math.abs(c), sq) * rx, y, z + Math.sign(s) * Math.pow(Math.abs(s), sq) * rz]; });
  const body = (rings) => G.loft(rings, { closed: true, flip: rings.at(-1)[0][1] > rings[0][0][1], capStart: true, capEnd: true });
  const f = variant === 1; // tones: 0 skin, 1 top, 2 trousers, 3 hair and shoes
  part(0, 1, () => body(f ? [ell(0.9, 0.158, 0.115), ell(0.98, 0.145, 0.105), ell(1.08, 0.12, 0.088), ell(1.24, 0.142, 0.108), ell(1.37, 0.155, 0.092), ell(1.44, 0.105, 0.066), ell(1.48, 0.052, 0.05)] : [ell(0.93, 0.15, 0.105), ell(1.02, 0.142, 0.1), ell(1.15, 0.152, 0.105), ell(1.3, 0.182, 0.115), ell(1.41, 0.188, 0.092), ell(1.47, 0.12, 0.07), ell(1.5, 0.06, 0.056)]));
  part(0, 2, () => body([ell(0.83, 0.148, 0.108), ell(0.9, 0.158, 0.114), ell(0.98, 0.15, 0.104)]));
  part(9, 0, () => { body([ell(1.46, 0.052, 0.055, 0, 0.005), ell(1.58, 0.05, 0.053, 0, -0.005)]); body([ell(1.555, 0.03, 0.04, 0, -0.025), ell(1.58, 0.055, 0.075, 0, -0.012), ell(1.63, 0.07, 0.09), ell(1.69, 0.077, 0.098), ell(1.75, 0.073, 0.092), ell(1.79, 0.045, 0.06)]); G.box(0, 1.645, -0.1, 0.022, 0.035, 0.024, { faces: 'nsewtb' }); });
  part(9, 3, () => { body([ell(f ? 1.5 : 1.64, f ? 0.085 : 0.078, 0.05, 0, 0.065), ell(1.7, 0.086, 0.075, 0, 0.038), ell(1.76, 0.085, 0.098, 0, 0.012), ell(1.805, 0.062, 0.075, 0, 0.005), ell(1.825, 0.02, 0.03)]); for (const x of [-0.03, 0.03]) G.box(x, 1.682, -0.096, 0.018, 0.009, 0.01, { faces: 'nsewtb' }); });
  for (const s of [-1, 1]) { const b = s < 0 ? 1 : 3, a = s < 0 ? 5 : 7, x = s * 0.088, ax = s * (f ? 0.17 : 0.208), ay = 1.42;
    part(b, 2, () => body([ell(0.92, 0.085, 0.095, x), ell(0.7, 0.072, 0.08, x), ell(0.52, 0.057, 0.063, x), ell(0.45, 0.045, 0.05, x)])); part(b + 1, 2, () => body([ell(0.55, 0.045, 0.05, x), ell(0.5, 0.056, 0.062, x), ell(0.36, 0.052, 0.06, x, 0.012), ell(0.1, 0.042, 0.045, x, 0.008)]));
    part(b + 1, 3, () => body([ell(0.0, 0.045, 0.125, x, -0.045), ell(0.045, 0.047, 0.125, x, -0.045), ell(0.09, 0.044, 0.07, x, -0.005), ell(0.12, 0.044, 0.048, x, 0.01)]));
    part(a, 1, () => body([ell(ay + 0.03, 0.03, 0.04, ax - s * 0.02), ell(ay - 0.02, 0.055, 0.058, ax), ell(1.28, 0.047, 0.05, ax + s * 0.012), ell(1.13, 0.04, 0.043, ax + s * 0.02), ell(1.08, 0.03, 0.033, ax + s * 0.02)])); part(a + 1, 1, () => body([ell(1.17, 0.032, 0.035, ax + s * 0.02), ell(1.12, 0.04, 0.043, ax + s * 0.02), ell(0.93, 0.031, 0.034, ax + s * 0.028)])); part(a + 1, 0, () => body([ell(0.94, 0.026, 0.03, ax + s * 0.028), ell(0.87, 0.022, 0.042, ax + s * 0.026, -0.005), ell(0.78, 0.014, 0.028, ax + s * 0.022, -0.012)])); }
  const g = G.build(); g.setAttribute('aBone', new THREE.Float32BufferAttribute(bones, 1)); g.deleteAttribute('uv'); g.deleteAttribute('aCol'); return g;
}
const VERT = 'attribute vec4 aMat; attribute float aBone; attribute vec4 aAnim, aPose; uniform sampler2D uBones; uniform float uHead; attribute vec3 aSkin, aTop, aPants, aHair;\nvarying vec3 vTone; varying float vPart;\nvec3 rx(vec3 p, float y, float z, float a){ float c = cos(a), s = sin(a); p.y -= y; p.z -= z; p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); p.y += y; p.z += z; return p; }';
const BEGIN = /* glsl */`
{ vec3 p = transformed; float ph = aAnim.x, mv = aAnim.y, air = aAnim.w; float A = .44 * min(mv, 1.5), sL = sin(ph), sR = -sL;
  float run = clamp(mv - 1., 0., 1.);
  if (aBone > .5 && aBone < 2.5) { if (aBone > 1.5) p = rx(p, .5, 0., -(max(0., cos(ph)) * (.75 + run) * min(mv, 1.) + air * .9)); p = rx(p, .92, 0., sL * A + air * .5); }
  else if (aBone > 2.5 && aBone < 4.5) { if (aBone > 3.5) p = rx(p, .5, 0., -(max(0., -cos(ph)) * (.75 + run) * min(mv, 1.) + air * .5)); p = rx(p, .92, 0., sR * A + air * .15); }
  else if (aBone > 4.5 && aBone < 8.5) { bool rt = aBone > 6.5; float up = (rt ? sL : sR) * A * .8, fo = .18 + run * 1.1, hit = clamp(rt ? aPose.y : -aPose.y, 0., 1.), gd = clamp(aPose.z * 2., 0., 1.), am = clamp(aPose.z * 2. - 1., 0., 1.);
    up = mix(up, .85, gd); fo = mix(fo, 1.95, gd); up = mix(up, 1.5, am); fo = mix(fo, .06, am); up = mix(up, 1.6, hit); fo = mix(fo, .05, hit); if (rt) { up = mix(up, .72, aPose.w); fo = mix(fo, 2.25, aPose.w); }
    if (aBone < 5.5 || (rt && aBone < 7.5)) {} else p = rx(p, 1.13, 0., fo); p = rx(p, 1.42, 0., up); if (hit > 0.) p.x += (rt ? -.1 : .1) * hit * smoothstep(1.3, .8, transformed.y); }
  else if (aBone > 8.5) p = vec3(0., 1.52, 0.) + (p - vec3(0., 1.52, 0.)) * uHead;
  p.y += abs(cos(ph)) * .035 * min(mv, 1.) + sin(uTime * 1.6 + ph) * .004; p = rx(p, 0., 0., -.06 * mv - run * .1);
  if (aAnim.z > 0.) { p = rx(p, 0., 0., aAnim.z * 1.45); p.y += .12 * aAnim.z; }
  transformed = p; }
if (aPose.x > -.5) { ivec2 at = ivec2(int(aBone + .5) * 3, int(aPose.x + .5)); vec4 r0 = texelFetch(uBones, at, 0), r1 = texelFetch(uBones, at + ivec2(1, 0), 0), r2 = texelFetch(uBones, at + ivec2(2, 0), 0), q = vec4(position, 1.); if (aBone > 8.5) q.xyz = vec3(0., 1.52, 0.) + (q.xyz - vec3(0., 1.52, 0.)) * uHead; transformed = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
#ifdef STANDARD
  vec3 rn = vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)); transformedNormal = (viewMatrix * vec4(rn, 0.)).xyz; vNormal = normalize(transformedNormal);
#endif
}
vTone = aMat.x < .5 ? aSkin : aMat.x < 1.5 ? aTop : aMat.x < 2.5 ? aPants : aHair; vPart = aMat.x;`;

const SKIN = ['#f0c8a8', '#d9a47c', '#a86f48', '#7a4a2e', '#4e2f1f', '#e6b592'], TOP = ['#c8452f', '#26466d', '#e8e2d2', '#2f2f33', '#7a8f6a', '#c79a3b', '#8a5a7a', '#4f7f8a', '#d9d9dc', '#5a3a2c'], PANTS = ['#1f2733', '#3a3f45', '#6b5a48', '#28303f', '#8a8475', '#15171a'], HAIR = ['#1a1310', '#3b2518', '#6b4526', '#b98a4e', '#8c8a88', '#0e0e10'];

export class People {
  constructor(count) {
    const mat = patch(new THREE.MeshStandardMaterial(), { key: 'human', loose: 1, vertHead: VERT, begin: BEGIN, fragHead: 'varying vec3 vTone; varying float vPart;', frag: 'diffuseColor.rgb = vTone; roughT = vPart < .5 ? .55 : .85; if (vPart > .5 && vPart < 2.5) diffuseColor.rgb *= .88 + .2 * vnoise(vWorld0 * 40.);' }), dep = depthTwin({ loose: 1, key: 'human', vertHead: VERT, begin: BEGIN });
    this.R = rng(31); this.group = new THREE.Group(); this.list = []; this.t = 0; this.max = count;
    this.meshes = [0, 1].map((v) => { const g = humanGeometry(v), n = count + 2, at = (s) => new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); for (const [k, s] of [['aAnim', 4], ['aPose', 4], ['aSkin', 3], ['aTop', 3], ['aPants', 3], ['aHair', 3]]) g.setAttribute(k, at(s)); const m = new THREE.InstancedMesh(g, mat, n); m.customDepthMaterial = dep; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; });
    for (let k = 0; k < count; k++) { const p = this.make(k % 2); this.respawn(p, { x: 0, z: 50 }, 10, 170); this.list.push(p); }
    this.player = this.make(0); Object.assign(this.player, { top: new THREE.Color('#d8d3c6'), pants: new THREE.Color('#23303f'), hair: new THREE.Color('#2a1a12'), h: 1, show: false });
  }
  make(v) { const R = this.R, c = (a) => new THREE.Color(R.pick(a)); return { v, pos: new THREE.Vector3(), yaw: 0, phase: R() * 6, move: 1, fall: 0, air: 0, speed: R.range(1.05, 1.65), h: R.range(0.92, 1.06), skin: c(SKIN), top: c(TOP), pants: c(PANTS), hair: c(HAIR), show: true, wait: 0, dodge: new THREE.Vector3(), alert: R() < 0.35, hp: 100, panic: 0, fight: false, atk: 0, hand: 1, aim: 0, smoke: 0, rag: null }; }
  corner(b, k, inset) { const [sx, sz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k]; return [b[0] * 100 + sx * (40.6 - inset), b[1] * 100 + sz * (40.6 - inset)]; }
  respawn(p, focus, r0, r1) {
    const R = this.R; for (let t = 0; t < 40; t++) { const b = [R.int(-4, 4), R.int(-4, 4)], k = R.int(0, 3); p.inset = R.range(2, 3.4); const A = this.corner(b, k, p.inset), k2 = (k + 1) % 4, B = this.corner(b, k2, p.inset), f = R(); const x = A[0] + (B[0] - A[0]) * f, z = A[1] + (B[1] - A[1]) * f, d = Math.hypot(x - focus.x, z - focus.z); if (d < r0 || d > r1 || inPark(x, z, -6)) continue; Object.assign(p, { block: b, corner: k, next: k2, cross: false }); p.pos.set(x, KERB, z); p.fall = 0; p.down = 0; p.dodge.set(0, 0, 0); p.hp = 100; p.panic = 0; p.fight = p.gone = false; p.atk = p.aim = 0; return; }
  }
  choose(p) { // at a corner: keep walking round the block, or cross one of the two streets
    const R = this.R, b = p.block, k = p.next; p.corner = k; const r = R(); if (r < 0.45) { p.next = R() < 0.5 ? (k + 1) % 4 : (k + 3) % 4; p.cross = false; return; }
    const horiz = R() < 0.5, sx = k === 1 || k === 2 ? 1 : -1, sz = k >= 2 ? 1 : -1, nb = horiz ? [b[0] + sx, b[1]] : [b[0], b[1] + sz]; if (Math.abs(nb[0]) > 4 || Math.abs(nb[1]) > 4) { p.next = (k + 1) % 4; p.cross = false; return; }
    p.nextBlock = nb; p.next = horiz ? [1, 0, 3, 2][k] : [3, 2, 1, 0][k]; p.cross = horiz ? 'x' : 'z';
  }
  update(dt, focus, cars) {
    this.t += dt; const fast = cars.filter((c) => c.mode === 'driven' || c.mode === 'loose' || c.mode === 'traffic'); this.hit = null;
    for (const p of this.active = this.list.slice(0, this.max)) {
      if (p.rag) { const r = p.rag; if (p.hp > 0 && r.age > (p.ko || 2.2) && r.still > 0.9 && !this.calm) this.getUp(p); else if (p.hp <= 0 && r.age > 45) { this.rags.stop(p); p.gone = true; } if (p.rag) continue; }
      if (p.gone) { this.respawn(p, focus, 60, 175); continue; } p.atk = Math.max(0, p.atk - dt); if (this.freeze) { p.move = 0; continue; }
      const dF = Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z); if (dF > 190) { this.respawn(p, focus, 70, 175); continue; }
      if (p.down > 0) { p.down -= dt; p.fall += ((p.down > 0.7 ? 1 : 0) - p.fall) * Math.min(1, dt * 7); p.move = 0; p.pos.addScaledVector(p.dodge, dt); p.dodge.multiplyScalar(Math.exp(-dt * 3)); continue; } p.fall *= Math.exp(-dt * 6); if (p.fall < 0.01) p.fall = 0;
      if (p.fight) { this.brawl(p, dt, focus, dF); continue; } if (p.panic > 0) { p.panic -= dt; if (!p.turned) { p.turned = true; if (!p.cross) { const A = this.corner(p.block, p.corner, p.inset), B = this.corner(p.block, p.next, p.inset), far = (q) => Math.hypot(q[0] - focus.x, q[1] - focus.z); if (far(A) > far(B)) [p.corner, p.next] = [p.next, p.corner]; } } } else p.turned = false;
      const [tx, tz] = this.corner(p.cross ? p.nextBlock : p.block, p.next, p.inset), dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.6) { if (p.cross) p.block = p.nextBlock; this.choose(p); continue; }
      let sp = p.panic > 0 ? 4.9 : p.speed; const road = (v) => Math.abs(((v % 100) + 100) % 100 - 50) < 9.4, onRoad = p.cross === 'x' ? road(p.pos.x) : p.cross === 'z' ? road(p.pos.z) : false;
      if (p.cross && !onRoad) { const mid = p.cross === 'x' ? Math.sign(dx) * 50 + Math.round(p.pos.x / 100) * 100 : Math.sign(dz) * 50 + Math.round(p.pos.z / 100) * 100, toKerb = Math.abs(mid - (p.cross === 'x' ? p.pos.x : p.pos.z)) - 9.4, line = p.cross === 'x' ? p.pos.z : p.pos.x, node = Math.abs(line) < 440 && Math.abs(mid) < 440; if (toKerb > 0 && toKerb < 1 && node && (signal(p.cross, this.t) !== 0 || signal(p.cross, this.t + 5) !== 0) && d > 12 && !(p.panic > 0)) sp = 0; } else if (onRoad) sp *= 1.25;
      // Step aside for anything fast, and fall over if it arrives first.
      for (const c of fast) { const cx = p.pos.x - c.pos.x, cz = p.pos.z - c.pos.z, q = cx * cx + cz * cz; if (q > 260) continue; const v = Math.abs(c.speed); const fx = -Math.sin(c.yaw ?? 0), fz = -Math.cos(c.yaw ?? 0), s = Math.sign(c.speed) || 1, ah = (cx * fx + cz * fz) * s, sd = -cx * fz + cz * fx, w = c.spec.W / 2; if (c.mode === 'traffic' && !onRoad) continue; if (Math.abs(ah) < c.spec.L / 2 + 0.2 && Math.abs(sd) < w + 0.25 && Math.abs(c.pos.y - p.pos.y) < 1) { if (v > 2.5) { if (this.onCar?.(p, c, v)) break; p.down = 3.4; p.dodge.set(-fz * Math.sign(sd || 1) * 3 + fx * s * v * 0.5, 0, fx * Math.sign(sd || 1) * 3 + fz * s * v * 0.5); if (c.mode === 'driven') this.hit = p; } else { p.pos.x += -fz * Math.sign(sd || 1) * dt * 2; p.pos.z += fx * Math.sign(sd || 1) * dt * 2; } } else if (v > 4 && ah > 0 && ah < v * 1.1 + 3 && Math.abs(sd) < w + 1.3 && c.mode === 'driven' && p.alert) { p.dodge.x += -fz * Math.sign(sd || 1) * dt * 26; p.dodge.z += fx * Math.sign(sd || 1) * dt * 26; sp = 2.6; } }
      if (dF < 1 && !focus.inCar) { p.dodge.x += (p.pos.x - focus.x) * dt * 14; p.dodge.z += (p.pos.z - focus.z) * dt * 14; }
      p.dodge.multiplyScalar(Math.exp(-dt * 4)); p.pos.x += p.dodge.x * dt; p.pos.z += p.dodge.z * dt; p.cur = (p.cur || 0) + (sp - (p.cur || 0)) * Math.min(1, dt * 5); p.pos.x += (dx / d) * p.cur * dt; p.pos.z += (dz / d) * p.cur * dt; const yaw = Math.atan2(-dx, -dz); let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 6); p.move = p.cur > 3 ? 1.7 : Math.min(1, p.cur / 1.3); p.phase += p.cur * (p.cur > 3 ? 2.7 : 4.3) * dt; const y = road(p.pos.x) || road(p.pos.z) ? 0 : KERB; p.pos.y += (y - p.pos.y) * Math.min(1, dt * 12);
    }
  }
  getUp(p) { const v = p.rag.bodies[0].rotation(); this.rags.stop(p); const f = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(v.x, v.y, v.z, v.w)); p.yaw = Math.atan2(-f.x, -f.z); p.pos.y = Math.max(0, p.pos.y - 0.6); p.fall = 1; p.down = 0.69; p.cur = 0; if (!p.fight) p.panic = 12; }
  /** Somebody who decided to hit back: closes in, swings, and gives up if the player gets away. */
  brawl(p, dt, focus, d) {
    if (d > 28 || focus.inCar || p.hp <= 0) { p.fight = false; p.panic = 6; return; } const dx = focus.x - p.pos.x, dz = focus.z - p.pos.z, yaw = Math.atan2(-dx, -dz); let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 9); p.aim += (0.5 - p.aim) * Math.min(1, dt * 8); p.dodge.multiplyScalar(Math.exp(-dt * 5)); p.pos.addScaledVector(p.dodge, dt); if (p.stun > 0) { p.stun -= dt; p.move = 0; return; }
    p.swing = (p.swing ?? 0.6) - dt; const want = d > 1.2 && !this.blocked?.(p, dx / d, dz / d) ? (d > 4 ? 4.4 : 2.8) : 0; p.cur = (p.cur || 0) + (want - (p.cur || 0)) * Math.min(1, dt * 7); p.pos.x += (dx / d) * p.cur * dt; p.pos.z += (dz / d) * p.cur * dt; p.move = Math.min(1.5, p.cur / 2); p.phase += p.cur * 3.2 * dt;
    if (d < 1.45 && p.swing < 0) { p.swing = 0.75 + this.R() * 0.6; p.atk = 0.36; p.hand = -p.hand; this.onSwing?.(p); }
  }
  /** Nearest person along a ray. */
  pick(o, d, max) { let best = null; for (const p of this.active || this.list) { if (p.rag || p.gone || p.fall > 0.5) continue; const x = o.x - p.pos.x, z = o.z - p.pos.z, a = d.x * d.x + d.z * d.z, test = (r, y0, y1) => { const b = x * d.x + z * d.z, c = x * x + z * z - r * r, q = b * b - a * c; if (q < 0 || a < 1e-6) return 0; const t = (-b - Math.sqrt(q)) / a, y = o.y + d.y * t - p.pos.y; return t > 0 && t < max && y > y0 * p.h && y < y1 * p.h ? t : 0; }; const hd = test(0.13 * (this.headScale || 1), 1.5, 1.5 + 0.34 * (this.headScale || 1)), bd = test(0.26, 0, 1.52), t = hd && bd ? Math.min(hd, bd) : hd || bd; if (t && (!best || t < best.t)) best = { p, t, head: hd > 0 && (!bd || hd <= bd + 0.1) }; } return best; }
  scare(x, z, r) { for (const p of this.active || []) if (!p.rag && !p.fight && Math.hypot(p.pos.x - x, p.pos.z - z) < r) p.panic = 9 + this.R() * 8; }
  draw(cam, dist = 170) {
    const n = [0, 0], M = this.M ||= new THREE.Matrix4(), Q = this.Q ||= new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3();
    for (const p of [this.player, ...(this.active || this.list)]) { if (!p.show || (p !== this.player && cam.position.distanceTo(p.pos) > dist)) continue; const m = this.meshes[p.v], i = n[p.v]++, g = m.geometry.attributes; if (p.rag) m.setMatrixAt(i, M.makeTranslation(p.rag.origin.x, p.rag.origin.y, p.rag.origin.z)); else m.setMatrixAt(i, M.compose(p.pos, Q.setFromAxisAngle(U, p.yaw), S.setScalar(p.h))); g.aPose.setXYZW(i, p.rag ? p.rag.slot : -1, p.atk > 0 ? Math.sin((p.atk / 0.36) * Math.PI) * p.hand : 0, p.aim, p.smoke); g.aAnim.setXYZW(i, p.phase, p.move, p.fall, p.air); for (const [k, c] of [['aSkin', p.skin], ['aTop', p.top], ['aPants', p.pants], ['aHair', p.hair]]) g[k].setXYZ(i, c.r, c.g, c.b); }
    this.meshes.forEach((m, v) => { m.count = n[v]; m.instanceMatrix.needsUpdate = true; for (const k of ['aAnim', 'aPose', 'aSkin', 'aTop', 'aPants', 'aHair']) m.geometry.attributes[k].needsUpdate = true; });
  }
}
