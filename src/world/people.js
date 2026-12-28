import * as THREE from 'three';
import { rng } from '../core/geo.js';
import { signal, inPark, KERB } from './city.js';
import { WALKERS, ROWS } from './cast.js';
import { pose, locals, NB } from './anim.js';
import { seatOf } from '../play/carmesh.js';
import { Geo, L } from '../core/geo.js';
import { looseMaterial } from '../core/materials.js';

const ROBE = ['#5440a8', '#2f5cb8', '#8a3490', '#2b8570', '#ad3040'], HANG = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), HOLD = [-1, 1].map((m) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, m * -0.45, m * -0.75, 'YXZ')).multiply(HANG)), GRASP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0.1, 0.1, 'YXZ')).multiply(HANG);
const DYE = ['#b23a2a', '#26466d', '#d9d4c4', '#2f2f33', '#5f7a55', '#c0922f', '#7d4a6e', '#3f7480', '#c9c9cc', '#5a3a2c', '#8f1f2f', '#1d5c4a'], WIDTH = NB * 12, V0 = new THREE.Vector3();

export class People {
  constructor(count, cast) {
    this.R = rng(31); this.group = new THREE.Group(); this.list = []; this.t = 0; this.max = count; this.cast = cast; this.extra = []; this.frame = 0;
    // One instanced mesh per body and level of detail
    this.pools = Object.fromEntries(Object.entries(cast.who).map(([k, w]) => [k, w.lod.map((g, l) => { const n = k === 'w1' ? 12 : 40, m = new THREE.InstancedMesh(g, cast.mat, n), at = (name, s) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s)); at('aInst', 2); at('aDye', 3); m.customDepthMaterial = cast.dep; m.castShadow = l < 2; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.group.add(m); return m; })]));
    for (let k = 0; k < count; k++) { const p = this.make(WALKERS[k % WALKERS.length]); this.respawn(p, { x: 0, z: 50 }, 10, 170); this.list.push(p); }
    this.player = this.make('p1'); Object.assign(this.player, { dye: new THREE.Color('#5b6672'), h: 1, show: false });
    this.props = looseMaterial(); const ph = new Geo(); ph.set({ color: '#15171a', rough: 0.25 }).box(0, -0.075, 0, 0.074, 0.15, 0.009, { faces: 'nsewtb' }); ph.set({ color: '#9fd0ff', glow: 0.5, rough: 0.1 }).box(0, -0.069, 0.0052, 0.066, 0.138, 0.0004, { faces: 's' }); this.phones = new THREE.InstancedMesh(ph.build(), this.props, 24); this.phones.frustumCulled = false; this.phones.count = 0; this.group.add(this.phones);
    // Wizards stand about in random places, each with a staff.
    const st = new Geo(), wood = { color: '#6b4a2e', layer: L.bark, rough: 0.8 }; let q = [0, 0, 0]; for (let k = 1; k <= 12; k++) { const n = [Math.sin(k * 1.3) * 0.012, k * 0.142, Math.cos(k * 1.9) * 0.012]; st.set(wood).tube(q, n, 0.017 + 0.004 * Math.sin(k * 2.1), 0.017 + 0.004 * Math.sin(k * 2.1 + 2.1), 9, false); q = n; } for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.283; let p = q; for (let j = 1; j <= 5; j++) { const t = j / 5, r = Math.sin(t * 2.6) * 0.062, n = [q[0] + Math.cos(a + t * 1.2) * r, q[1] + t * 0.17, q[2] + Math.sin(a + t * 1.2) * r]; st.set(wood).tube(p, n, 0.011 * (1 - t * 0.5), 0.011 * (0.9 - t * 0.5), 7, false); p = n; } } st.set({ color: '#8fe8ff', glow: 1.3, rough: 0.05 }).sphere(q[0], q[1] + 0.08, q[2], 0.034, 14, 1.4); this.staffGeo = st.build();
    this.wizards = ROBE.map((c) => { const p = this.make('w1'), staff = new THREE.Mesh(this.staffGeo, this.props); Object.assign(p, { wizard: true, move: 0, h: 1.02, dye: new THREE.Color(c), staff, rest: 0, texts: false }); staff.castShadow = true; this.group.add(staff); this.settle(p); return p; });
  }
  /** Puts a wizard on a random corner, away from the others and from anyone watching. */
  settle(p, focus = null) { for (let t = 0; t < 30; t++) { this.respawn(p, focus || { x: 0, z: 0 }, focus ? 90 : 0, 520); p.move = 0; if (!this.wizards || this.wizards.every((o) => o === p || o.pos.distanceTo(p.pos) > 85)) break; } p.yaw = this.R() * 6.28; p.rest = 0; }
  /** People for a car: a driver, and now and then somebody beside them. */
  crew(c) { const ppl = [0]; if (this.R() < 0.28) ppl.push(1); return ppl.map((k) => { const p = this.make(this.R.pick(WALKERS)); return Object.assign(p, { car: c, side: k ? 1 : -1, sit: 1, move: 0, h: Math.min(p.h, 0.98), texts: false }); }); }
  /** Seats someone in a car: hips on the seat, hands on the wheel if they are driving. */
  seated(p, c, driving) {
    const s = c.spec, a = seatOf(s, p.side ?? -1), h = p.h, w = a.wheel; p.pos.copy(c.pos); p.base = c.quat; p.yaw = c.yaw || 0; p.seat = [a.seat[0] / h, Math.min(a.seat[1], s.H - 0.045 - p.rig.sit * h * 0.95) / h, a.seat[2] / h]; const dead = p.hp <= 0 && p !== this.player; p.slump = dead ? Math.min(1, (p.slump || 0) + 0.06) : 0; p.reachL = p.reachR = null; if (!driving || dead) return;
    const t = Math.max(-1, Math.min(1, (c.steer || 0) * 3)); for (const m of [-1, 1]) { const g = Math.PI / 2 - m * 1.15 + t; p[m < 0 ? 'reachL' : 'reachR'] = { w: 1, p: [(w[0] + Math.cos(g) * 0.185 + m * 0.035) / h, (w[1] + Math.sin(g) * 0.17 - 0.03) / h, (w[2] + 0.075 + Math.sin(g) * 0.05) / h], q: HOLD[m < 0 ? 0 : 1].toArray(), curl: 1.05, pole: [m * 0.8, -0.7, 0.2] }; }
  }
  /** Someone steps out of a car and becomes part of the crowd again. */
  release(p, x, z, yaw) { const L2 = this.list, far = L2.reduce((a, b, i) => { const q = L2[a], d = (o) => (o.gone ? 1e9 : o.rag ? -1 : Math.hypot(o.pos.x - x, o.pos.z - z)); return d(b) > d(q) ? i : a; }, 0); Object.assign(p, { sit: 0, seat: null, base: null, car: null, reachL: null, reachR: null, slump: 0, cross: false, cur: 0, gone: false }); p.pos.set(x, p.pos.y, z); p.yaw = yaw; p.inset = 2.6; p.block = [Math.max(-4, Math.min(4, Math.round(x / 100))), Math.max(-4, Math.min(4, Math.round(z / 100)))]; let b = 0, bd = 1e9; for (let k = 0; k < 4; k++) { const q = this.corner(p.block, k, 2.6), d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; b = k; } } p.corner = (b + 1) % 4; p.next = b; p.panic = 14; p.turned = true; L2[far] = p; return p; }
  /** The crowd plus anyone gangs or police have put on the street. */
  get everyone() { return this.actors?.length ? this.list.concat(this.actors) : this.list; }
  make(kind) { const R = this.R; return { kind, rig: this.cast.who[kind].rig, seed: R(), pos: new THREE.Vector3(), yaw: 0, phase: R() * 6, move: 1, air: 0, up: 1, speed: R.range(1.05, 1.65), h: R.range(0.94, 1.05), dye: new THREE.Color(R.pick(DYE)), show: true, dodge: new THREE.Vector3(), alert: R() < 0.35, texts: R() < 0.16, hp: 100, panic: 0, fight: false, atk: 0, hand: 1, rag: null }; }
  corner(b, k, inset) { const [sx, sz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k]; return [b[0] * 100 + sx * (40.6 - inset), b[1] * 100 + sz * (40.6 - inset)]; }
  respawn(p, focus, r0, r1) {
    const R = this.R; for (let t = 0; t < 40; t++) { const b = [R.int(-4, 4), R.int(-4, 4)], k = R.int(0, 3); p.inset = R.range(2, 3.4); const A = this.corner(b, k, p.inset), k2 = (k + 1) % 4, B = this.corner(b, k2, p.inset), f = R(); const x = A[0] + (B[0] - A[0]) * f, z = A[1] + (B[1] - A[1]) * f, d = Math.hypot(x - focus.x, z - focus.z); if (d < r0 || d > r1 || inPark(x, z, -6)) continue; Object.assign(p, { block: b, corner: k, next: k2, cross: false }); p.pos.set(x, KERB, z); Object.assign(p, { up: 1, fromT: 0, atk: 0, guard: 0, flinch: 0, scared: 0, hp: 100, panic: 0, fight: false, gone: false, M: null }); p.dodge.set(0, 0, 0); return; }
  }
  choose(p) { // at a corner: keep walking round the block, or cross one of the two streets
    const R = this.R, b = p.block, k = p.next; p.corner = k; const r = R(); if (r < 0.45) { p.next = R() < 0.5 ? (k + 1) % 4 : (k + 3) % 4; p.cross = false; return; }
    const horiz = R() < 0.5, sx = k === 1 || k === 2 ? 1 : -1, sz = k >= 2 ? 1 : -1, nb = horiz ? [b[0] + sx, b[1]] : [b[0], b[1] + sz]; if (Math.abs(nb[0]) > 4 || Math.abs(nb[1]) > 4) { p.next = (k + 1) % 4; p.cross = false; return; }
    p.nextBlock = nb; p.next = horiz ? [1, 0, 3, 2][k] : [3, 2, 1, 0][k]; p.cross = horiz ? 'x' : 'z';
  }
  /** Wizards turn to face anyone who comes close, and drift off somewhere new after a gift. */
  wizardry(dt, focus) { for (const p of this.wizards) { const dx = focus.x - p.pos.x, dz = focus.z - p.pos.z, d = Math.hypot(dx, dz), near = d < 9 && !focus.inCar; p.rest = Math.max(0, p.rest - dt); if (p.moved && d > 70) { p.moved = false; this.settle(p, focus); continue; } const want = Math.atan2(-dx, -dz); let dy = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)); if (near) p.yaw += dy * Math.min(1, dt * 3); p.look = near ? [Math.max(-0.9, Math.min(0.9, dy)), 0.02] : [0.4 * Math.sin(this.t * 0.3 + p.seed * 9), 0]; const k = Math.min(1, dt * 4); p.talk = (p.talk || 0) + ((near && d < 5 && !(p.giveT > 0) ? 1 : 0) - (p.talk || 0)) * k; p.giveT = Math.max(0, (p.giveT || 0) - dt); p.give = Math.min(1, p.giveT / 0.4, Math.max(0, (1.7 - p.giveT) / 0.35)); p.move = 0; p.reachL = { w: 1, p: [-0.33, 1.2, -0.24], q: GRASP.toArray(), curl: 1.0 }; } }
  update(dt, focus, cars) {
    this.t += dt; this.wizardry(dt, focus); const fast = cars.filter((c) => c.mode === 'driven' || c.mode === 'cop' || c.mode === 'loose' || c.mode === 'traffic'); this.hit = null;
    for (const p of this.active = this.list.slice(0, this.max).concat(this.actors || [])) {
      if (p.rag) { const r = p.rag; if (p.hp > 0 && r.age > (p.ko || 2.2) && r.still > 0.9 && !this.calm) this.getUp(p); else if (p.hp <= 0 && r.age > 45) { this.rags.stop(p); p.gone = true; } if (p.rag) continue; }
      if (p.gone) { if (!p.mind) this.respawn(p, focus, 60, 175); continue; } p.atk = Math.max(0, p.atk - dt); if (this.freeze) { p.move = 0; continue; }
      const dF = Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z); if (dF > 190 && !p.mind) { this.respawn(p, focus, 70, 175); continue; }
      if (p.fromT > 0) p.fromT = Math.max(0, p.fromT - dt * 2.4); p.flinch = Math.max(0, (p.flinch || 0) - dt); if (p.up < 1) { p.up = Math.min(1, p.up + dt / 1.9); p.move = 0; p.cur = 0; continue; } const ease = (k, v, r) => { p[k] = (p[k] || 0) + (v - (p[k] || 0)) * Math.min(1, dt * r); }; if (p.mind) { if (!this.struck(p, fast)) this.combat.think(p, dt, focus, dF); continue; } ease('guard', p.fight ? 1 : 0, 6); ease('scared', p.panic > 0 && !p.fight ? 1 : 0, 5); ease('phone', p.texts && !(p.panic > 0) && !p.fight ? 1 : 0, 3); if (p.stun > 0 && !p.fight) { p.stun -= dt; p.move *= 0.8; p.dodge.multiplyScalar(Math.exp(-dt * 5)); p.pos.addScaledVector(p.dodge, dt); continue; }
      if (p.fight) { this.brawl(p, dt, focus, dF); continue; } if (p.panic > 0) { p.panic -= dt; if (!p.turned) { p.turned = true; if (!p.cross) { const A = this.corner(p.block, p.corner, p.inset), B = this.corner(p.block, p.next, p.inset), far = (q) => Math.hypot(q[0] - focus.x, q[1] - focus.z); if (far(A) > far(B)) [p.corner, p.next] = [p.next, p.corner]; } } } else p.turned = false;
      const [tx, tz] = this.corner(p.cross ? p.nextBlock : p.block, p.next, p.inset), dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.6) { if (p.cross) p.block = p.nextBlock; this.choose(p); continue; }
      let sp = p.panic > 0 ? 4.9 : p.speed; const road = (v) => Math.abs(((v % 100) + 100) % 100 - 50) < 9.4, onRoad = p.cross === 'x' ? road(p.pos.x) : p.cross === 'z' ? road(p.pos.z) : false;
      if (p.cross && !onRoad) { const mid = p.cross === 'x' ? Math.sign(dx) * 50 + Math.round(p.pos.x / 100) * 100 : Math.sign(dz) * 50 + Math.round(p.pos.z / 100) * 100, toKerb = Math.abs(mid - (p.cross === 'x' ? p.pos.x : p.pos.z)) - 9.4, line = p.cross === 'x' ? p.pos.z : p.pos.x, node = Math.abs(line) < 440 && Math.abs(mid) < 440; if (toKerb > 0 && toKerb < 1 && node && (signal(p.cross, this.t) !== 0 || signal(p.cross, this.t + 5) !== 0) && d > 12 && !(p.panic > 0)) sp = 0; } else if (onRoad) sp *= 1.25;
      // Step aside for anything fast, and fall over if it arrives first.
      for (const c of fast) { const cx = p.pos.x - c.pos.x, cz = p.pos.z - c.pos.z, q = cx * cx + cz * cz; if (q > 260) continue; const v = Math.abs(c.speed); const fx = -Math.sin(c.yaw ?? 0), fz = -Math.cos(c.yaw ?? 0), s = Math.sign(c.speed) || 1, ah = (cx * fx + cz * fz) * s, sd = -cx * fz + cz * fx, w = c.spec.W / 2; if (c.mode === 'traffic' && !onRoad) continue; if (Math.abs(ah) < c.spec.L / 2 + 0.2 && Math.abs(sd) < w + 0.25 && Math.abs(c.pos.y - p.pos.y) < 1) { if (v > 2.5) { if (this.onCar?.(p, c, v)) break;  } else { p.pos.x += -fz * Math.sign(sd || 1) * dt * 2; p.pos.z += fx * Math.sign(sd || 1) * dt * 2; } } else if (v > 4 && ah > 0 && ah < v * 1.1 + 3 && Math.abs(sd) < w + 1.3 && (c.mode === 'driven' || c.mode === 'cop') && (p.alert || c.mode === 'cop')) { p.dodge.x += -fz * Math.sign(sd || 1) * dt * 26; p.dodge.z += fx * Math.sign(sd || 1) * dt * 26; sp = 2.6; } }
      if (dF < 1 && !focus.inCar) { p.dodge.x += (p.pos.x - focus.x) * dt * 14; p.dodge.z += (p.pos.z - focus.z) * dt * 14; }
      p.dodge.multiplyScalar(Math.exp(-dt * 4)); p.pos.x += p.dodge.x * dt; p.pos.z += p.dodge.z * dt; p.cur = (p.cur || 0) + (sp - (p.cur || 0)) * Math.min(1, dt * 5); p.pos.x += (dx / d) * p.cur * dt; p.pos.z += (dz / d) * p.cur * dt; const yaw = Math.atan2(-dx, -dz); let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 6); p.move = p.cur > 3 ? 1.7 : Math.min(1, p.cur / 1.3); p.phase += p.cur * (p.cur > 3 ? 2.7 : 4.3) * dt; const y = road(p.pos.x) || road(p.pos.z) ? 0 : KERB; p.pos.y += (y - p.pos.y) * Math.min(1, dt * 12);
    }
  }
  /** Knocked down by a car? */
  struck(p, fast) { for (const c of fast) { if (c.mode === 'cop' && p.cop && Math.abs(c.speed) < 7) continue; const x = p.pos.x - c.pos.x, z = p.pos.z - c.pos.z; if (x * x + z * z > 60) continue; const fx = -Math.sin(c.yaw ?? 0), fz = -Math.cos(c.yaw ?? 0), ah = Math.abs(x * fx + z * fz), sd = -x * fz + z * fx, v = Math.abs(c.speed); if (ah < c.spec.L / 2 + 0.2 && Math.abs(sd) < c.spec.W / 2 + 0.25 && Math.abs(c.pos.y - p.pos.y) < 1) { if (v > 2.5) return !!this.onCar?.(p, c, v); p.pos.x += -fz * Math.sign(sd || 1) * 0.04; p.pos.z += fx * Math.sign(sd || 1) * 0.04; } } return false; }
  /** Out of a ragdoll and back on their feet: starts from exactly how they were lying. */
  getUp(p) {
    const up = V0.set(0, 1, 0).applyQuaternion(this.bodyQ(p.rag, 0)), f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.bodyQ(p.rag, 0)); p.prone = f.y < 0; const s = p.prone ? 1 : -1; p.yaw = Math.atan2(-up.x * s, -up.z * s); const hip = p.rag.bodies[10].translation(), ground = Math.abs(((hip.x % 100) + 100) % 100 - 50) < 9.4 || Math.abs(((hip.z % 100) + 100) % 100 - 50) < 9.4 ? 0 : KERB, base = hip.y > 1.4 ? hip.y - 0.25 : ground;
    p.from = locals(p.bq, p.yaw); this.rags.stop(p); p.pos.set(hip.x, base, hip.z); p.fromY = (hip.y - base) / p.h; p.fromT = 1; p.up = 0; p.cur = 0; if (!p.fight && !p.mind) p.panic = 12;
  }
  bodyQ(r, k) { const q = r.bodies[k].rotation(); return new THREE.Quaternion(q.x, q.y, q.z, q.w); }
  /** Somebody who decided to hit back: closes in, swings, and gives up if the player gets away. */
  brawl(p, dt, focus, d) {
    if (d > 28 || focus.inCar || p.hp <= 0) { p.fight = false; p.panic = 6; return; } const dx = focus.x - p.pos.x, dz = focus.z - p.pos.z, yaw = Math.atan2(-dx, -dz); let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 9); p.dodge.multiplyScalar(Math.exp(-dt * 5)); p.pos.addScaledVector(p.dodge, dt); if (p.stun > 0) { p.stun -= dt; p.move = 0; return; }
    p.swing = (p.swing ?? 0.6) - dt; const want = d > 1.2 && !this.blocked?.(p, dx / d, dz / d) ? (d > 4 ? 4.4 : 2.8) : 0; p.cur = (p.cur || 0) + (want - (p.cur || 0)) * Math.min(1, dt * 7); p.pos.x += (dx / d) * p.cur * dt; p.pos.z += (dz / d) * p.cur * dt; p.move = Math.min(1.5, p.cur / 2); p.phase += p.cur * 3.2 * dt;
    if (d < 1.45 && p.swing < 0) { p.swing = 0.75 + this.R() * 0.6; p.atk = 0.36; p.hand = -p.hand; this.onSwing?.(p); }
  }
  /** Nearest person along a ray, tested against where their head, body and legs really are. Finds drivers too. */
  pick(o, d, max, only = null, skip = null) {
    let best = null; const ball = (x, y, z, r) => { const a = x - o.x, b = y - o.y, c = z - o.z, t = a * d.x + b * d.y + c * d.z, q = a * a + b * b + c * c - t * t; return q < r * r && t > 0 ? Math.max(0.01, t - Math.sqrt(r * r - q)) : 0; }, hs = this.headScale || 1;
    for (const p of only || [...(this.active || this.list), ...this.wizards]) { if (p === skip || p.rag || p.gone || !p.pos) continue; const h = p.h, P = p.bp, X = p.pos.x, Y = p.pos.y, Z = p.pos.z, at = (t, head) => { if (t && t < max && (!best || t < best.t)) best = { p, t, head }; }; if (!ball(X, Y + 0.9 * h, Z, 1.5 * hs)) continue;
      if (!P || !p.M) { at(ball(X, Y + 1.66 * h, Z, 0.13 * hs), true); for (const y of [0.3, 0.6, 0.95, 1.2, 1.4]) at(ball(X, Y + y * h, Z, 0.2), false); continue; } const j = (b, r, k = 0, dy = 0) => ball(X + P[b * 3] + (P[k * 3] - P[b * 3]) * (k ? 0.5 : 0), Y + P[b * 3 + 1] + dy + (P[k * 3 + 1] - P[b * 3 + 1]) * (k ? 0.5 : 0), Z + P[b * 3 + 2] + (P[k * 3 + 2] - P[b * 3 + 2]) * (k ? 0.5 : 0), r);
      const hd = ball(X + P[12] + p.M[4 * 12 + 1] * 0.09, Y + P[13] + p.M[4 * 12 + 5] * 0.09, Z + P[14] + p.M[4 * 12 + 9] * 0.09, 0.125 * hs); at(hd, true); for (const [b, r, k, dy] of [[0, 0.17], [1, 0.16], [2, 0.18], [2, 0.17, 0, 0.14], [11, 0.1, 12], [20, 0.1, 21], [12, 0.075, 13], [21, 0.075, 22], [6, 0.06, 7], [15, 0.06, 16]]) at(j(b, r, k, dy || 0), false); }
    return best;
  }
  scare(x, z, r) { for (const p of this.active || []) if (!p.rag && !p.fight && !p.mind && Math.hypot(p.pos.x - x, p.pos.z - z) < r) p.panic = 9 + this.R() * 8; }
  /** Poses everybody who can be seen, then fills the instance buffers. Far away, poses refresh every few frames. */
  draw(cam, dist = 170, time = this.t) {
    const M = (this.Mx ||= new THREE.Matrix4()), f = V0.set(0, 0, -1).applyQuaternion(cam.quaternion), fx = f.x, fz = f.z, cp = cam.position, D = this.cast.data; this.frame++; let row = 0; for (const k in this.pools) for (const m of this.pools[k]) m.count = 0;
    const one = (p, i) => {
      if (!p.show || row >= ROWS) return; const dx = p.pos.x - cp.x, dz = p.pos.z - cp.z, d = Math.hypot(dx, p.pos.y - cp.y, dz); if (p !== this.player && (d > dist || (d > 14 && dx * fx + dz * fz < -8))) return;
      if (!p.rag && (!p.M || d < 28 || (this.frame + i) % (d < 60 ? 2 : 4) === 0)) pose(p, time, this.headScale || 1); const q = this.detail || 1, l = d < 15 * q || p === this.player ? 0 : d < 48 * q ? 1 : 2, m = this.pools[p.kind][l], n = m.count, g = m.geometry.attributes; if (n >= g.aDye.count) return; m.count++;
      const o = p.rag ? p.rag.origin : p.pos; m.setMatrixAt(n, M.makeTranslation(o.x, o.y, o.z)); g.aInst.setXY(n, row, this.cast.who[p.kind].layer); g.aDye.setXYZ(n, p.dye.r, p.dye.g, p.dye.b); D.set(p.M, row * WIDTH); row++;
    }; let ph = 0; one(this.player, 0); this.extra.forEach(one); for (const p of this.wizards) { const n = row; one(p, 0); p.staff.visible = row > n; if (row > n) { p.staff.position.set(p.pos.x + p.bp[24] - Math.cos(p.yaw) * 0.02 - Math.sin(p.yaw) * 0.085, p.pos.y, p.pos.z + p.bp[26] + Math.sin(p.yaw) * 0.02 - Math.cos(p.yaw) * 0.085); p.staff.rotation.y = p.yaw; } } (this.active || this.list).forEach((p, i) => { if (!p.gone) one(p, i); });
    for (const p of this.active || this.list) if (p.phone > 0.6 && !p.rag && !p.gone && p.M && ph < 24 && p.pos.distanceTo(cp) < 35) { const b = 17 * 4, q = this.Qp ||= new THREE.Quaternion(), v = V0.set(-0.03, -0.1, -0.03).applyQuaternion(q.set(p.bq[b], p.bq[b + 1], p.bq[b + 2], p.bq[b + 3])); this.phones.setMatrixAt(ph++, M.compose(v.add(p.pos).add({ x: p.bp[51], y: p.bp[52], z: p.bp[53] }), q.multiply(this.Qf ||= new THREE.Quaternion().setFromEuler(new THREE.Euler(2.7, 0.5, 0))), (this.One ||= new THREE.Vector3(1, 1, 1)))); } this.phones.count = ph; if (ph) this.phones.instanceMatrix.needsUpdate = true;
    for (const k in this.pools) for (const m of this.pools[k]) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aInst.needsUpdate = m.geometry.attributes.aDye.needsUpdate = true; } if (row) this.cast.tex.needsUpdate = true;
  }
}
