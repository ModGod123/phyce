import * as THREE from 'three';
import { rot } from './damage.js';

export const BONES = 10, RAGS = 18;
const G = 0x00020000 | 0xfffd; // limbs touch everything except other limbs
// centre, half size (box) or [half length, radius] (capsule), mass. Order matches the bones in the people mesh.
const BODY = [
  { c: [0, 1.17, 0], box: [0.15, 0.29, 0.1], m: 34 }, { c: [-0.088, 0.71, 0], cap: [0.13, 0.07], m: 8 }, { c: [-0.088, 0.27, 0], cap: [0.17, 0.05], m: 4.5 }, { c: [0.088, 0.71, 0], cap: [0.13, 0.07], m: 8 }, { c: [0.088, 0.27, 0], cap: [0.17, 0.05], m: 4.5 },
  { c: [-0.215, 1.28, 0], cap: [0.09, 0.045], m: 2.4 }, { c: [-0.235, 0.96, 0], cap: [0.12, 0.036], m: 1.7 }, { c: [0.215, 1.28, 0], cap: [0.09, 0.045], m: 2.4 }, { c: [0.235, 0.96, 0], cap: [0.12, 0.036], m: 1.7 }, { c: [0, 1.66, 0], ball: 0.105, m: 5 }];
// parent, child, joint position, and a bend range for hinges
const JOINT = [[0, 9, [0, 1.52, 0]], [0, 1, [-0.088, 0.92, 0]], [0, 3, [0.088, 0.92, 0]], [1, 2, [-0.088, 0.5, 0], [-2.3, 0]], [3, 4, [0.088, 0.5, 0], [-2.3, 0]], [0, 5, [-0.205, 1.41, 0]], [0, 7, [0.205, 1.41, 0]], [5, 6, [-0.225, 1.13, 0], [0, 2.4]], [7, 8, [0.225, 1.13, 0], [0, 2.4]]];

export class Ragdolls {
  constructor(phys) { this.p = phys; this.live = []; this.byHandle = new Map(); this.data = new Float32Array(RAGS * BONES * 3 * 4); this.tex = new THREE.DataTexture(this.data, BONES * 3, RAGS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.free = Array.from({ length: RAGS }, (_, k) => k); }
  /** Turns a standing person into loose jointed bodies moving at `vel`. */
  start(p, vel, twist = 3) {
    if (p.rag) return p.rag; const { R, world } = this.p; if (!this.free.length) { const o = this.live.reduce((a, b) => (a.age > b.age ? a : b)); this.stop(o.p); o.p.gone = true; } const q = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }, h = p.h, r = { p, slot: this.free.pop(), age: 0, still: 0, h, bodies: [] };
    for (const b of BODY) { const o = rot(q, b.c[0] * h, b.c[1] * h, b.c[2] * h), body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.pos.x + o.x, p.pos.y + o.y + 0.03, p.pos.z + o.z).setRotation(q).setLinvel(vel.x, vel.y, vel.z).setAngvel({ x: (Math.random() - 0.5) * twist, y: (Math.random() - 0.5) * twist, z: (Math.random() - 0.5) * twist }).setLinearDamping(0.12).setAngularDamping(b.ball ? 3 : 1.6).setCcdEnabled(!b.cap)); const d = b.box ? R.ColliderDesc.cuboid(...b.box.map((x) => x * h)) : b.ball ? R.ColliderDesc.ball(b.ball * h) : R.ColliderDesc.capsule(b.cap[0] * h, b.cap[1] * h); world.createCollider(d.setMass(b.m).setFriction(0.85).setRestitution(0.05).setCollisionGroups(G), body); r.bodies.push(body); this.byHandle.set(body.handle, r); }
    for (const [a, b, at, lim] of JOINT) { const loc = (k) => ({ x: (at[0] - BODY[k].c[0]) * h, y: (at[1] - BODY[k].c[1]) * h, z: (at[2] - BODY[k].c[2]) * h }), d = lim ? R.JointData.revolute(loc(a), loc(b), { x: 1, y: 0, z: 0 }) : R.JointData.spherical(loc(a), loc(b)); if (lim) { d.limitsEnabled = true; d.limits = lim; } world.createImpulseJoint(d, r.bodies[a], r.bodies[b], true); }
    p.rag = r; this.live.push(r); this.write(r); return r;
  }
  hit(r, at, imp) { let best = r.bodies[0], bd = 9; for (const b of r.bodies) { const t = b.translation(), d = Math.hypot(t.x - at.x, t.y - at.y, t.z - at.z); if (d < bd) { bd = d; best = b; } } best.applyImpulse(imp, true); r.bodies[0].applyImpulse({ x: imp.x * 0.5, y: imp.y * 0.5, z: imp.z * 0.5 }, true); r.still = 0; }
  stop(p) { const r = p.rag; if (!r) return; for (const b of r.bodies) { this.byHandle.delete(b.handle); this.p.world.removeRigidBody(b); } this.free.push(r.slot); this.live.splice(this.live.indexOf(r), 1); p.rag = null; }
  write(r) { const T = r.bodies[0].translation(), D = this.data, h = r.h; r.p.pos.set(T.x, T.y - 1.17 * h, T.z); r.origin = { x: T.x, y: T.y, z: T.z }; r.bodies.forEach((b, k) => { const t = b.translation(), q = b.rotation(), X = rot(q, h, 0, 0), Y = rot(q, 0, h, 0), Z = rot(q, 0, 0, h), c = BODY[k].c, o = (r.slot * BONES * 3 + k * 3) * 4; ['x', 'y', 'z'].forEach((a, i) => { D[o + i * 4] = X[a]; D[o + i * 4 + 1] = Y[a]; D[o + i * 4 + 2] = Z[a]; D[o + i * 4 + 3] = t[a] - T[a] - (X[a] * c[0] + Y[a] * c[1] + Z[a] * c[2]); }); }); this.tex.needsUpdate = true; }
  update(dt) { for (const r of [...this.live]) { r.age += dt; const v = r.bodies[0].linvel(); r.still = Math.hypot(v.x, v.y, v.z) < 0.35 ? r.still + dt : 0; this.write(r); if (r.bodies[0].translation().y < -6) { this.stop(r.p); r.p.gone = true; } } }
}
