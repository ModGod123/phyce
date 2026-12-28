import * as THREE from 'three';
import { Geo, L, rng } from '../core/geo.js';
import { patch, depthTwin } from '../core/materials.js';
import { signal, inPark, KERB } from './city.js';

// Bones: 0 body, 1/2 left leg upper/lower, 3/4 right leg, 5/6 left arm, 7/8 right arm. The walk cycle runs entirely on the GPU.
function humanGeometry(variant) {
  const G = new Geo(), bones = []; const part = (bone, tone, fn) => { const n0 = G.count; G.set({ rough: tone === 0 ? 0.55 : 0.85, layer: tone }); fn(); for (let i = n0; i < G.count; i++) bones.push(bone); };
  const ell = (y, rx, rz, x = 0, z = 0, n = 12, sq = 0.82) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.pow(Math.abs(c), sq) * rx, y, z + Math.sign(s) * Math.pow(Math.abs(s), sq) * rz]; });
  const body = (rings) => G.loft(rings, { closed: true, flip: true, capStart: true, capEnd: true });
  const f = variant === 1; // tones: 0 skin, 1 top, 2 trousers, 3 hair and shoes
  part(0, 1, () => body(f ? [ell(0.9, 0.158, 0.115), ell(0.98, 0.145, 0.105), ell(1.08, 0.12, 0.088), ell(1.24, 0.142, 0.108), ell(1.37, 0.155, 0.092), ell(1.44, 0.105, 0.066), ell(1.48, 0.052, 0.05)] : [ell(0.93, 0.15, 0.105), ell(1.02, 0.142, 0.1), ell(1.15, 0.152, 0.105), ell(1.3, 0.182, 0.115), ell(1.41, 0.188, 0.092), ell(1.47, 0.12, 0.07), ell(1.5, 0.06, 0.056)]));
  part(0, 2, () => body([ell(0.83, 0.148, 0.108), ell(0.9, 0.158, 0.114), ell(0.98, 0.15, 0.104)]));
  part(0, 0, () => { body([ell(1.46, 0.052, 0.055, 0, 0.005), ell(1.58, 0.05, 0.053, 0, -0.005)]); body([ell(1.555, 0.03, 0.04, 0, -0.025), ell(1.58, 0.055, 0.075, 0, -0.012), ell(1.63, 0.07, 0.09), ell(1.69, 0.077, 0.098), ell(1.75, 0.073, 0.092), ell(1.79, 0.045, 0.06)]); G.box(0, 1.645, -0.1, 0.022, 0.035, 0.024, { faces: 'nsewtb' }); });
  part(0, 3, () => { body([ell(f ? 1.5 : 1.64, f ? 0.085 : 0.078, 0.05, 0, 0.065), ell(1.7, 0.086, 0.075, 0, 0.038), ell(1.76, 0.085, 0.098, 0, 0.012), ell(1.805, 0.062, 0.075, 0, 0.005), ell(1.825, 0.02, 0.03)]); for (const x of [-0.03, 0.03]) G.box(x, 1.682, -0.096, 0.018, 0.009, 0.01, { faces: 'nsewtb' }); });
  for (const s of [-1, 1]) { const b = s < 0 ? 1 : 3, a = s < 0 ? 5 : 7, x = s * 0.088, ax = s * (f ? 0.17 : 0.208), ay = 1.42;
    part(b, 2, () => body([ell(0.92, 0.085, 0.095, x), ell(0.7, 0.072, 0.08, x), ell(0.52, 0.057, 0.063, x), ell(0.45, 0.045, 0.05, x)])); part(b + 1, 2, () => body([ell(0.55, 0.045, 0.05, x), ell(0.5, 0.056, 0.062, x), ell(0.36, 0.052, 0.06, x, 0.012), ell(0.1, 0.042, 0.045, x, 0.008)]));
    part(b + 1, 3, () => body([ell(0.0, 0.045, 0.125, x, -0.045), ell(0.045, 0.047, 0.125, x, -0.045), ell(0.09, 0.044, 0.07, x, -0.005), ell(0.12, 0.044, 0.048, x, 0.01)]));
    part(a, 1, () => body([ell(ay + 0.03, 0.03, 0.04, ax - s * 0.02), ell(ay - 0.02, 0.055, 0.058, ax), ell(1.28, 0.047, 0.05, ax + s * 0.012), ell(1.13, 0.04, 0.043, ax + s * 0.02), ell(1.08, 0.03, 0.033, ax + s * 0.02)])); part(a + 1, 1, () => body([ell(1.17, 0.032, 0.035, ax + s * 0.02), ell(1.12, 0.04, 0.043, ax + s * 0.02), ell(0.93, 0.031, 0.034, ax + s * 0.028)])); part(a + 1, 0, () => body([ell(0.94, 0.026, 0.03, ax + s * 0.028), ell(0.87, 0.022, 0.042, ax + s * 0.026, -0.005), ell(0.78, 0.014, 0.028, ax + s * 0.022, -0.012)])); }
  const g = G.build(); g.setAttribute('aBone', new THREE.Float32BufferAttribute(bones, 1)); g.deleteAttribute('uv'); g.deleteAttribute('aCol'); return g;
}
const VERT = 'attribute vec4 aMat; attribute float aBone; attribute vec4 aAnim; attribute vec3 aSkin, aTop, aPants, aHair;\nvarying vec3 vTone; varying float vPart;\nvec3 rx(vec3 p, float y, float z, float a){ float c = cos(a), s = sin(a); p.y -= y; p.z -= z; p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); p.y += y; p.z += z; return p; }';
const BEGIN = /* glsl */`
{ vec3 p = transformed; float ph = aAnim.x, mv = aAnim.y, air = aAnim.w; float A = .44 * min(mv, 1.5), sL = sin(ph), sR = -sL;
  float run = clamp(mv - 1., 0., 1.);
  if (aBone > .5 && aBone < 2.5) { if (aBone > 1.5) p = rx(p, .5, 0., -(max(0., cos(ph)) * (.75 + run) * min(mv, 1.) + air * .9)); p = rx(p, .92, 0., sL * A + air * .5); }
  else if (aBone > 2.5 && aBone < 4.5) { if (aBone > 3.5) p = rx(p, .5, 0., -(max(0., -cos(ph)) * (.75 + run) * min(mv, 1.) + air * .5)); p = rx(p, .92, 0., sR * A + air * .15); }
  else if (aBone > 4.5 && aBone < 6.5) { if (aBone > 5.5) p = rx(p, 1.13, 0., .18 + run * 1.1); p = rx(p, 1.42, 0., sR * A * .8); }
  else if (aBone > 6.5) { if (aBone > 7.5) p = rx(p, 1.13, 0., .18 + run * 1.1); p = rx(p, 1.42, 0., sL * A * .8); }
  p.y += abs(cos(ph)) * .035 * min(mv, 1.) + sin(uTime * 1.6 + ph) * .004; p = rx(p, 0., 0., -.06 * mv - run * .1);
  if (aAnim.z > 0.) { p = rx(p, 0., 0., aAnim.z * 1.45); p.y += .12 * aAnim.z; }
  transformed = p; }
vTone = aMat.x < .5 ? aSkin : aMat.x < 1.5 ? aTop : aMat.x < 2.5 ? aPants : aHair; vPart = aMat.x;`;

const SKIN = ['#f0c8a8', '#d9a47c', '#a86f48', '#7a4a2e', '#4e2f1f', '#e6b592'], TOP = ['#c8452f', '#26466d', '#e8e2d2', '#2f2f33', '#7a8f6a', '#c79a3b', '#8a5a7a', '#4f7f8a', '#d9d9dc', '#5a3a2c'], PANTS = ['#1f2733', '#3a3f45', '#6b5a48', '#28303f', '#8a8475', '#15171a'], HAIR = ['#1a1310', '#3b2518', '#6b4526', '#b98a4e', '#8c8a88', '#0e0e10'];

export class People {
  constructor(count) {
    const mat = patch(new THREE.MeshStandardMaterial(), { key: 'human', loose: 1, vertHead: VERT, begin: BEGIN, fragHead: 'varying vec3 vTone; varying float vPart;', frag: 'diffuseColor.rgb = vTone; roughT = vPart < .5 ? .55 : .85; if (vPart > .5 && vPart < 2.5) diffuseColor.rgb *= .88 + .2 * vnoise(vWorld0 * 40.);' }), dep = depthTwin({ loose: 1, key: 'human', vertHead: VERT, begin: BEGIN });
    this.R = rng(31); this.group = new THREE.Group(); this.list = []; this.t = 0; this.max = count;
    this.meshes = [0, 1].map((v) => { const g = humanGeometry(v), n = count + 2, at = (s) => new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); for (const [k, s] of [['aAnim', 4], ['aSkin', 3], ['aTop', 3], ['aPants', 3], ['aHair', 3]]) g.setAttribute(k, at(s)); const m = new THREE.InstancedMesh(g, mat, n); m.customDepthMaterial = dep; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; });
    for (let k = 0; k < count; k++) { const p = this.make(k % 2); this.respawn(p, { x: 0, z: 50 }, 10, 170); this.list.push(p); }
    this.player = this.make(0); Object.assign(this.player, { top: new THREE.Color('#d8d3c6'), pants: new THREE.Color('#23303f'), hair: new THREE.Color('#2a1a12'), h: 1, show: false });
  }
  make(v) { const R = this.R, c = (a) => new THREE.Color(R.pick(a)); return { v, pos: new THREE.Vector3(), yaw: 0, phase: R() * 6, move: 1, fall: 0, air: 0, speed: R.range(1.05, 1.65), h: R.range(0.92, 1.06), skin: c(SKIN), top: c(TOP), pants: c(PANTS), hair: c(HAIR), show: true, wait: 0, dodge: new THREE.Vector3() }; }
  corner(b, k, inset) { const [sx, sz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k]; return [b[0] * 100 + sx * (40.6 - inset), b[1] * 100 + sz * (40.6 - inset)]; }
  respawn(p, focus, r0, r1) {
    const R = this.R; for (let t = 0; t < 40; t++) { const b = [R.int(-4, 4), R.int(-4, 4)], k = R.int(0, 3); p.inset = R.range(2, 3.4); const A = this.corner(b, k, p.inset), k2 = (k + 1) % 4, B = this.corner(b, k2, p.inset), f = R(); const x = A[0] + (B[0] - A[0]) * f, z = A[1] + (B[1] - A[1]) * f, d = Math.hypot(x - focus.x, z - focus.z); if (d < r0 || d > r1 || inPark(x, z, -6)) continue; Object.assign(p, { block: b, corner: k, next: k2, cross: false }); p.pos.set(x, KERB, z); p.fall = 0; p.down = 0; p.dodge.set(0, 0, 0); return; }
  }
  choose(p) { // at a corner: keep walking round the block, or cross one of the two streets
    const R = this.R, b = p.block, k = p.next; p.corner = k; const r = R(); if (r < 0.45) { p.next = R() < 0.5 ? (k + 1) % 4 : (k + 3) % 4; p.cross = false; return; }
    const horiz = R() < 0.5, sx = k === 1 || k === 2 ? 1 : -1, sz = k >= 2 ? 1 : -1, nb = horiz ? [b[0] + sx, b[1]] : [b[0], b[1] + sz]; if (Math.abs(nb[0]) > 4 || Math.abs(nb[1]) > 4) { p.next = (k + 1) % 4; p.cross = false; return; }
    p.nextBlock = nb; p.next = horiz ? [1, 0, 3, 2][k] : [3, 2, 1, 0][k]; p.cross = horiz ? 'x' : 'z';
  }
  update(dt, focus, cars) {
    this.t += dt; const fast = cars.filter((c) => c.mode === 'driven' || c.mode === 'loose' || c.mode === 'traffic'); this.hit = null;
    for (const p of this.list) {
      const dF = Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z); if (dF > 190) { this.respawn(p, focus, 70, 175); continue; }
      if (p.down > 0) { p.down -= dt; p.fall += ((p.down > 0.7 ? 1 : 0) - p.fall) * Math.min(1, dt * 7); p.move = 0; p.pos.addScaledVector(p.dodge, dt); p.dodge.multiplyScalar(Math.exp(-dt * 3)); continue; } p.fall *= Math.exp(-dt * 6); if (p.fall < 0.01) p.fall = 0;
      const [tx, tz] = this.corner(p.cross ? p.nextBlock : p.block, p.next, p.inset), dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.6) { if (p.cross) p.block = p.nextBlock; this.choose(p); continue; }
      let sp = p.speed; const road = (v) => Math.abs(((v % 100) + 100) % 100 - 50) < 9.4, onRoad = p.cross === 'x' ? road(p.pos.x) : p.cross === 'z' ? road(p.pos.z) : false;
      if (p.cross && !onRoad) { const mid = p.cross === 'x' ? Math.sign(dx) * 50 + Math.round(p.pos.x / 100) * 100 : Math.sign(dz) * 50 + Math.round(p.pos.z / 100) * 100, toKerb = Math.abs(mid - (p.cross === 'x' ? p.pos.x : p.pos.z)) - 9.4, line = p.cross === 'x' ? p.pos.z : p.pos.x, node = Math.abs(line) < 440 && Math.abs(mid) < 440; if (toKerb > 0 && toKerb < 1 && node && (signal(p.cross, this.t) !== 0 || signal(p.cross, this.t + 5) !== 0) && d > 12) sp = 0; } else if (onRoad) sp *= 1.25;
      // Step aside for anything fast, and fall over if it arrives first.
      for (const c of fast) { const cx = p.pos.x - c.pos.x, cz = p.pos.z - c.pos.z, q = cx * cx + cz * cz; if (q > 260) continue; const v = Math.abs(c.speed); const fx = -Math.sin(c.yaw ?? 0), fz = -Math.cos(c.yaw ?? 0), s = Math.sign(c.speed) || 1, ah = (cx * fx + cz * fz) * s, sd = -cx * fz + cz * fx, w = c.spec.W / 2; if (c.mode === 'traffic' && !onRoad) continue; if (Math.abs(ah) < c.spec.L / 2 + 0.2 && Math.abs(sd) < w + 0.25 && Math.abs(c.pos.y - p.pos.y) < 1) { if (v > 2.5) { p.down = 3.4; p.dodge.set(-fz * Math.sign(sd || 1) * 3 + fx * s * v * 0.5, 0, fx * Math.sign(sd || 1) * 3 + fz * s * v * 0.5); if (c.mode === 'driven') this.hit = p; } else { p.pos.x += -fz * Math.sign(sd || 1) * dt * 2; p.pos.z += fx * Math.sign(sd || 1) * dt * 2; } } else if (v > 4 && ah > 0 && ah < v * 1.1 + 3 && Math.abs(sd) < w + 1.3 && c.mode === 'driven') { p.dodge.x += -fz * Math.sign(sd || 1) * dt * 26; p.dodge.z += fx * Math.sign(sd || 1) * dt * 26; sp = 2.6; } }
      if (dF < 1 && !focus.inCar) { p.dodge.x += (p.pos.x - focus.x) * dt * 14; p.dodge.z += (p.pos.z - focus.z) * dt * 14; }
      p.dodge.multiplyScalar(Math.exp(-dt * 4)); p.pos.x += p.dodge.x * dt; p.pos.z += p.dodge.z * dt; p.cur = (p.cur || 0) + (sp - (p.cur || 0)) * Math.min(1, dt * 5); p.pos.x += (dx / d) * p.cur * dt; p.pos.z += (dz / d) * p.cur * dt; const yaw = Math.atan2(-dx, -dz); let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 6); p.move = Math.min(1, p.cur / 1.3); p.phase += p.cur * 4.3 * dt; const y = road(p.pos.x) || road(p.pos.z) ? 0 : KERB; p.pos.y += (y - p.pos.y) * Math.min(1, dt * 12);
    }
  }
  draw(cam, dist = 170) {
    const n = [0, 0], M = this.M ||= new THREE.Matrix4(), Q = this.Q ||= new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3();
    for (const p of [this.player, ...this.list]) { if (!p.show || (p !== this.player && cam.position.distanceTo(p.pos) > dist)) continue; const m = this.meshes[p.v], i = n[p.v]++, g = m.geometry.attributes; m.setMatrixAt(i, M.compose(p.pos, Q.setFromAxisAngle(U, p.yaw), S.setScalar(p.h))); g.aAnim.setXYZW(i, p.phase, p.move, p.fall, p.air); for (const [k, c] of [['aSkin', p.skin], ['aTop', p.top], ['aPants', p.pants], ['aHair', p.hair]]) g[k].setXYZ(i, c.r, c.g, c.b); }
    this.meshes.forEach((m, v) => { m.count = n[v]; m.instanceMatrix.needsUpdate = true; for (const k of ['aAnim', 'aSkin', 'aTop', 'aPants', 'aHair']) m.geometry.attributes[k].needsUpdate = true; });
  }
}
