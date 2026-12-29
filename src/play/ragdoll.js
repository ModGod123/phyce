import * as THREE from 'three';
import { rot } from './damage.js';
import { NB, PLAIN, pose, rows, nlerp } from '../world/anim.js';

export const RAGS = 18;
const G = 0x00020000 | 0xfffd; // limbs touch everything except other limbs
const mid = (a, b, t = 0.5) => a.map((v, i) => v + (b[i] - v) * t);
// Eleven bodies: 0 chest, 1/2 left leg, 3/4 right leg, 5/6 left arm, 7/8 right arm, 9 head, 10 hips. Sizes come from each person's own joints.
const build = (J) => { const len = (a, b) => Math.hypot(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]), limb = (a, b, r, m, more = 0) => ({ c: mid(J[a], J[b]), cap: [Math.max(0.03, len(a, b) / 2 + more - r), r], m, bone: a }), up = (b, y) => [J[b][0], J[b][1] + y, J[b][2]];
  const body = [{ c: up(2, 0.1), box: [0.15, 0.15, 0.1], m: 24, bone: 2 }, limb(11, 12, 0.07, 8), limb(12, 13, 0.05, 4.5, 0.03), limb(20, 21, 0.07, 8), limb(21, 22, 0.05, 4.5, 0.03), limb(6, 7, 0.045, 2.4), limb(7, 8, 0.036, 1.7, 0.05), limb(15, 16, 0.045, 2.4), limb(16, 17, 0.036, 1.7, 0.05), { c: up(4, 0.09), ball: 0.11, m: 5, bone: 4 }, { c: up(0, 0.02), box: [0.14, 0.09, 0.1], m: 14, bone: 0 }];
  // parent, child, the joint between them, and a bend range for hinges
  return { body, joint: [[0, 9, J[3]], [10, 0, J[1]], [10, 1, J[11]], [10, 3, J[20]], [1, 2, J[12], [-2.3, 0]], [3, 4, J[21], [-2.3, 0]], [0, 5, J[6]], [0, 7, J[15]], [5, 6, J[7], [0, 2.4]], [7, 8, J[16], [0, 2.4]]] }; };
// Which body carries each bone; the waist and neck sit between two.
const OF = [10, 10, 0, 0, 9, 0, 5, 6, 6, 6, 6, 1, 2, 2, 0, 7, 8, 8, 8, 8, 3, 4, 4], BETWEEN = { 1: 0, 3: 9 };

export class Ragdolls {
  constructor(phys) { this.p = phys; this.live = []; this.byHandle = new Map(); this.free = Array.from({ length: RAGS }, (_, k) => k); }
  /** Turns a person into loose jointed bodies moving at `vel`, starting from the pose they are in. */
  start(p, vel, twist = 3) {
    if (p.rag) return p.rag; const { R, world } = this.p; if (!this.free.length) { const o = this.live.reduce((a, b) => (a.age > b.age ? a : b)); this.stop(o.p); o.p.gone = true; } const rig = p.rig || PLAIN, spec = (rig.rag ||= build(rig.J)), h = p.h; if (!p.M) { p.phase ??= 0; pose(p, 0); } const r = { p, slot: this.free.pop(), age: 0, still: 0, h, bodies: [], joints: [], spec, rig };
    for (const b of spec.body) { const i = b.bone, q = { x: p.bq[i * 4], y: p.bq[i * 4 + 1], z: p.bq[i * 4 + 2], w: p.bq[i * 4 + 3] }, J = rig.J[i], o = rot(q, (b.c[0] - J[0]) * h, (b.c[1] - J[1]) * h, (b.c[2] - J[2]) * h), body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.pos.x + p.bp[i * 3] + o.x, p.pos.y + p.bp[i * 3 + 1] + o.y + 0.03, p.pos.z + p.bp[i * 3 + 2] + o.z).setRotation(q).setLinvel(vel.x, vel.y, vel.z).setAngvel({ x: (Math.random() - 0.5) * twist, y: (Math.random() - 0.5) * twist, z: (Math.random() - 0.5) * twist }).setLinearDamping(0.12).setAngularDamping(b.ball ? 3 : 1.6).setCcdEnabled(!b.cap)); const d = b.box ? R.ColliderDesc.cuboid(...b.box.map((x) => x * h)) : b.ball ? R.ColliderDesc.ball(b.ball * h) : R.ColliderDesc.capsule(b.cap[0] * h, b.cap[1] * h); world.createCollider(d.setMass(b.m).setFriction(0.85).setRestitution(0.05).setCollisionGroups(G), body); r.bodies.push(body); this.byHandle.set(body.handle, r); }
    for (const [a, b, at, lim] of spec.joint) { const loc = (k) => ({ x: (at[0] - spec.body[k].c[0]) * h, y: (at[1] - spec.body[k].c[1]) * h, z: (at[2] - spec.body[k].c[2]) * h }), d = lim ? R.JointData.revolute(loc(a), loc(b), { x: 1, y: 0, z: 0 }) : R.JointData.spherical(loc(a), loc(b)); if (lim) { d.limitsEnabled = true; d.limits = lim; } r.joints.push(world.createImpulseJoint(d, r.bodies[a], r.bodies[b], true)); }
    p.rag = r; this.live.push(r); this.write(r); return r;
  }
  hit(r, at, imp) { let best = r.bodies[0], bd = 9; for (const b of r.bodies) { const t = b.translation(), d = Math.hypot(t.x - at.x, t.y - at.y, t.z - at.z); if (d < bd) { bd = d; best = b; } } best.applyImpulse(imp, true); r.bodies[0].applyImpulse({ x: imp.x * 0.5, y: imp.y * 0.5, z: imp.z * 0.5 }, true); r.still = 0; }
  /** Muscle: legs that buckle instead of vanishing, an effort to stay upright, a hand to the wound, and squirming while there's life left. */
  strain(r, dt) {
    dt = Math.min(dt, 0.05); const p = r.p, B = r.bodies, alive = p.hp > 0, knee = (k, at, s) => { // a capped spring in place of the engine's own joint motors, which can blow up here
      if (!r.joints[4 + k]) return; const T = B[1 + k * 2], S = B[2 + k * 2], a = T.rotation(), b = S.rotation(), ax = rot(a, 1, 0, 0), x = a.w * b.x - a.x * b.w - a.y * b.z + a.z * b.y, w = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z, now = 2 * Math.atan2(x * Math.sign(w || 1), Math.abs(w)), u = S.angvel(), v = T.angvel(), rel = (u.x - v.x) * ax.x + (u.y - v.y) * ax.y + (u.z - v.z) * ax.z, t = Math.max(-60, Math.min(60, (Math.max(-2.1, at) - now) * s - rel * Math.min(3.5, s * 0.1))) * dt; S.applyTorqueImpulse({ x: ax.x * t, y: ax.y * t, z: ax.z * t }, true); T.applyTorqueImpulse({ x: -ax.x * t, y: -ax.y * t, z: -ax.z * t }, true); }; r.tone = Math.max(0, r.tone - dt * 0.95); r.sore = (alive && r.age < 7.5) || r.tone > 0;
    const hip = B[10].translation(), up = hip.y - (r.y0 ??= p.pos.y) > 0.4 * r.h ? r.tone : 0; if (up > 0) { for (const b of [B[0], B[10]]) b.applyImpulse({ x: 0, y: 38 * 9.81 * 0.95 * up * dt, z: 0 }, true); const u = rot(B[0].rotation(), 0, 1, 0), k = 34 * up * dt; B[0].applyTorqueImpulse({ x: -u.z * k, y: 0, z: u.x * k }, true); knee(0, -0.5 - r.age * 1.2, 60 * up); knee(1, -0.35 - r.age * 1.6, 60 * up); }
    else if (alive && r.age > 0.7 && r.age < 7) { const bad = p.limp || [0, 0]; for (const k of [0, 1]) knee(k, -0.95 + 0.6 * Math.sin(r.age * (2.1 + k * 0.7) + (p.seed || 0) * 9) - 0.4 * bad[k], 9); }
    const c = p.clutch?.at; if (!c || r.age > 7 || (!alive && r.tone <= 0)) return; const T = B[{ gut: 10, chest: 0, head: 9, armL: 5, armR: 7, legL: 1, legR: 3 }[c]], a = T.translation(); for (const f of c === 'gut' ? [6, 8] : [c === 'armL' || c === 'legR' ? 8 : c === 'armR' || c === 'legL' ? 6 : 8]) { const q = B[f].translation(), v = B[f].linvel(), w = T.linvel(), s = 9 * dt, I = { x: ((a.x - q.x) * 6 - (v.x - w.x)) * s, y: ((a.y - q.y) * 6 - (v.y - w.y)) * s, z: ((a.z - q.z) * 6 - (v.z - w.z)) * s }; B[f].applyImpulse(I, true); T.applyImpulse({ x: -I.x, y: -I.y, z: -I.z }, true); }
  }
  stop(p) { const r = p.rag; if (!r) return; for (const b of r.bodies) { this.byHandle.delete(b.handle); this.p.world.removeRigidBody(b); } this.free.push(r.slot); this.live.splice(this.live.indexOf(r), 1); p.rag = null; }
  /** Copies the bodies back onto the bones. */
  write(r) {
    const p = r.p, T = r.bodies[10].translation(), J = r.rig.J, h = r.h, S = r.spec.body, bq = p.bq, bp = p.bp; r.origin = { x: T.x, y: T.y, z: T.z }; p.pos.set(T.x, T.y - J[0][1] * h, T.z); const Qs = (r.q ||= new Float32Array(44)); r.bodies.forEach((b, k) => { const q = b.rotation(); Qs[k * 4] = q.x; Qs[k * 4 + 1] = q.y; Qs[k * 4 + 2] = q.z; Qs[k * 4 + 3] = q.w; });
    for (let b = 0; b < NB; b++) { const k = OF[b], t = r.bodies[k].translation(), c = S[k].c, o = rot({ x: Qs[k * 4], y: Qs[k * 4 + 1], z: Qs[k * 4 + 2], w: Qs[k * 4 + 3] }, (J[b][0] - c[0]) * h, (J[b][1] - c[1]) * h, (J[b][2] - c[2]) * h); for (let i = 0; i < 4; i++) bq[b * 4 + i] = Qs[k * 4 + i]; if (BETWEEN[b] !== undefined && !(b === 3 && r.headless)) nlerp(bq, b * 4, Qs, BETWEEN[b] * 4, 0.5); const x = t.x - T.x + o.x, y = t.y - T.y + o.y, z = t.z - T.z + o.z; rows(p.M, b, bq, b * 4, x, y, z, h, J[b]); bp[b * 3] = x; bp[b * 3 + 1] = y + J[0][1] * h; bp[b * 3 + 2] = z; }
  }
  update(dt) { for (const r of [...this.live]) { r.age += dt; const v = r.bodies[0].linvel(); r.still = Math.hypot(v.x, v.y, v.z) < 0.35 ? r.still + dt : 0; if (r.tone > 0 || r.sore) this.strain(r, dt); this.write(r); if (r.bodies[0].translation().y < -6) { this.stop(r.p); r.p.gone = true; } } }
}
