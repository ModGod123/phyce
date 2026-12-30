import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Drive } from './drive.js';
import { HALF } from '../world/layout.js';

export const STEP = 1 / 120;
const E = new THREE.Euler(), Q = new THREE.Quaternion();

export async function createPhysics(colliders, ramps) {
  await RAPIER.init(); const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = STEP;
  // Rapier halts for good on a ray with no direction, so such rays simply hit nothing.
  for (const k of ['castRay', 'castRayAndGetNormal']) { const cast = world[k]; world[k] = (r, ...a) => (r.dir.x ** 2 + r.dir.y ** 2 + r.dir.z ** 2 > 1e-9 && Number.isFinite(r.origin.x + r.origin.y + r.origin.z) ? cast.call(world, r, ...a) : null); }
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(HALF + 30, 1, HALF + 30).setTranslation(0, -1, 0).setFriction(0.8), fixed);
  // Only the city blocks around the player exist in physics; Rapier re-indexes every collider on every step, so the rest would be wasted work.
  const cells = new Map(), live = new Map(), key = (x, z) => Math.round(x / 100) + ',' + Math.round(z / 100); const put = (c) => { if (Math.max(c.w, c.d) > 120) make(c); else { const k = key(c.x, c.z); cells.has(k) ? cells.get(k).push(c) : cells.set(k, [c]); } };
  const make = (c) => { const d = RAPIER.ColliderDesc.cuboid(c.w / 2, c.h / 2, c.d / 2); if (c.pitch) { Q.setFromEuler(E.set(c.pitch, 0, 0)); d.setTranslation(c.x, c.y, c.z).setRotation(Q).setFriction(0.7); } else d.setTranslation(c.x, c.y + c.h / 2, c.z).setFriction(0.5); return world.createCollider(d, fixed); };
  colliders.forEach(put); ramps.forEach(put); let at = '';
  const stream = (x, z) => { const k = key(x, z); if (k === at) return; at = k; const cx = Math.round(x / 100), cz = Math.round(z / 100), want = new Set(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) want.add(cx + i + ',' + (cz + j)); for (const [q, list] of live) if (!want.has(q)) { for (const c of list) world.removeCollider(c, false); live.delete(q); } for (const q of want) if (!live.has(q) && cells.has(q)) live.set(q, cells.get(q).map(make)); world.updateSceneQueries?.(); };
  stream(0, 0); world.step(); return { R: RAPIER, world, stream };
}

/** On-foot movement: a capsule that climbs kerbs and stairs, with weight behind every start and stop. */
export class Walker {
  constructor({ R, world }, x, y, z) {
    this.world = world; this.R = R; this.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + 0.9, z)); this.col = world.createCollider(R.ColliderDesc.capsule(0.58, 0.3), this.body);
    this.cc = world.createCharacterController(0.02); this.cc.enableAutostep(0.36, 0.16, true); this.cc.enableSnapToGround(0.35); this.cc.setMaxSlopeClimbAngle(0.95); this.cc.setMinSlopeSlideAngle(1.0); this.cc.setApplyImpulsesToDynamicBodies(true); this.cc.setCharacterMass(80);
    this.vel = new THREE.Vector3(); this.pos = new THREE.Vector3(x, y, z); this.prev = this.pos.clone(); this.grounded = this.on = true; this.coyote = 0; this.stride = 0; this.landed = 0; this.mul = this.leap = this.grav = 1;
  }
  teleport(x, y, z) { this.pos.set(x, y, z); this.prev.copy(this.pos); this.vel.set(0, 0, 0); this.body.setTranslation({ x, y: y + 0.9, z }, true); this.body.setNextKinematicTranslation({ x, y: y + 0.9, z }); }
  enable(on) { if (on !== this.on) this.col.setEnabled((this.on = on)); }
  /** Room for a standing body at x, y, z? */
  fits(x, y, z) { const R = this.R; return !this.world.intersectionWithShape({ x, y: y + 0.95, z }, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(0.56, 0.32), R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, this.col); }
  /** The nearest spot to x, z where a person can stand, so nobody arrives inside a wall. */
  clear(x, y, z) { for (let r = 0; r < 24; r += 0.8) for (let i = 0, n = r ? Math.ceil(r * 5) : 1; i < n; i++) { const a = (i / n) * 6.2832, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (this.fits(u, y, v)) return { x: u, y, z: v }; } return { x, y, z }; }
  /** Free flight for the dev menu. */
  fly(dt, inp, dir, right) { const s = (inp.sprint ? 40 : 14) * this.mul, v = this.vel.set(0, 0, 0).addScaledVector(dir, inp.y * s).addScaledVector(right, inp.x * s); v.y += ((inp.up ? 1 : 0) - (inp.slow ? 1 : 0)) * s * 0.7; this.prev.copy(this.pos); this.pos.addScaledVector(v, dt); this.pos.clamp({ x: -900, y: 0, z: -900 }, { x: 900, y: 600, z: 900 }); this.speed = 0; this.grounded = false; this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + 0.9, z: this.pos.z }); }
  step(dt, inp, yaw) {
    const top = (inp.sprint ? 6.6 : inp.slow ? 1.5 : 3.1) * this.mul, l = Math.hypot(inp.x, inp.y) || 1, k = Math.min(1, Math.hypot(inp.x, inp.y)), s = Math.sin(yaw), c = Math.cos(yaw), tx = ((inp.x * c - inp.y * s) / l) * top * k, tz = ((-inp.x * s - inp.y * c) / l) * top * k; // forward is -z at yaw 0
    const hopping = this.hop > 0 && inp.up && (inp.jump = inp.jump || this.grounded, true); // the bunny-hop hack: held jump fires on landing, and the ground never gets to slow you
    if (hopping) { const v = Math.hypot(this.vel.x, this.vel.z); if (k > 0) { const to = Math.min(Math.max(v, top) * (this.grounded && v > 2 ? 1.1 : 1), Math.max(top, this.hop)), a = Math.min(1, dt * 7), x = (v > 0.1 ? this.vel.x / v : 0) * (1 - a) + (tx / (top * k)) * a, z = (v > 0.1 ? this.vel.z / v : 0) * (1 - a) + (tz / (top * k)) * a, n = Math.hypot(x, z) || 1; this.vel.x = (x / n) * to; this.vel.z = (z / n) * to; } }
    const acc = hopping ? 0 : (this.grounded ? (k > 0 ? 15 : 19) : 4.5) * dt * Math.max(1, this.mul), dx = tx - this.vel.x, dz = tz - this.vel.z, dl = Math.hypot(dx, dz); if (hopping) { /* keeps its speed */ } else if (dl > acc) { this.vel.x += (dx / dl) * acc; this.vel.z += (dz / dl) * acc; } else { this.vel.x = tx; this.vel.z = tz; }
    this.coyote = this.grounded ? 0.12 : this.coyote - dt; if (inp.jump && this.coyote > 0) { this.vel.y = 4.7 * Math.sqrt(this.leap); this.coyote = 0; this.grounded = false; this.jumped = true; } else if (this.grounded && this.vel.y < 0) this.vel.y = -1.2; else this.vel.y -= 13.5 * this.grav * dt;
    if (this.vel.y > 0) this.cc.disableSnapToGround(); else this.cc.enableSnapToGround(0.35);
    this.cc.computeColliderMovement(this.col, { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt }, this.R.QueryFilterFlags.EXCLUDE_SENSORS); const m = this.cc.computedMovement(), was = this.grounded, vy = this.vel.y; this.grounded = this.cc.computedGrounded() && this.vel.y <= 0.01; if (this.grounded && !was) { this.landed = Math.min(1, -vy / 8); this.fell = Math.max(this.fell || 0, -vy); }
    this.prev.copy(this.pos); this.pos.x += m.x; this.pos.y += m.y; this.pos.z += m.z; if (!this.grounded && this.vel.y > 0 && m.y < this.vel.y * dt * 0.3) this.vel.y = 0; if (Math.abs(m.x) < Math.abs(this.vel.x * dt) * 0.3) this.vel.x *= 0.7; if (Math.abs(m.z) < Math.abs(this.vel.z * dt) * 0.3) this.vel.z *= 0.7;
    // Kerbs and stairs: when something low blocks the way, step onto it if there's room to stand.
    const sp = Math.hypot(this.vel.x, this.vel.z); if (was && k > 0 && Math.hypot(m.x, m.z) < 0.6 * Math.hypot(tx, tz) * Math.min(dt, 0.02)) {
      const ux = tx / Math.hypot(tx, tz), uz = tz / Math.hypot(tx, tz), R = this.R, h = this.world.castRay(new R.Ray({ x: this.pos.x + ux * 0.4, y: this.pos.y + 0.42, z: this.pos.z + uz * 0.4 }, { x: 0, y: -1, z: 0 }), 0.6, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, this.col), up = h ? 0.42 - h.timeOfImpact : 0;
      if (up > 0.04 && up < 0.38) { const nx = this.pos.x + ux * 0.14, ny = this.pos.y + up + 0.03, nz = this.pos.z + uz * 0.14; if (!this.world.intersectionWithShape({ x: nx, y: ny + 0.9, z: nz }, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(0.58, 0.28), R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, this.col)) { this.pos.set(nx, ny, nz); const v = Math.max(sp, 1.6); this.vel.x = ux * v; this.vel.z = uz * v; } }
    }
    if (this.pos.y < -4) this.teleport(47, 0.4, 30); this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + 0.9, z: this.pos.z }); this.speed = Math.min(Math.hypot(this.vel.x, this.vel.z), Math.hypot(this.pos.x - this.prev.x, this.pos.z - this.prev.z) / dt + 0.2); if (this.grounded) this.stride += this.speed * dt;
  }
}

/** Gives bodies to the cars close to the player only, so hundreds of parked cars cost nothing. */
export class CarBodies {
  constructor(phys, fleet) { this.p = phys; this.fleet = fleet; this.live = new Map(); this.byHandle = new Map(); this.damage = null; }
  make(c) {
    const { R, world } = this.p, s = c.spec, kin = c.mode === 'traffic', d = (kin ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic().setLinearDamping(1.1).setAngularDamping(1.6)).setTranslation(c.pos.x, c.pos.y, c.pos.z).setRotation(c.quat); const body = world.createRigidBody(d); if (!kin) body.sleep();
    const [fr, re] = this.damage?.short(c) || [0, 0], col = world.createCollider(R.ColliderDesc.cuboid(s.W / 2 - 0.02 - Math.min(0.12, (fr + re) * 0.15), (s.belt - 0.06) / 2, s.L / 2 - 0.03 - (fr + re) / 2).setTranslation(0, (s.belt + 0.02) / 2, (fr - re) / 2).setFriction(0.75).setMass(s.mass).setRestitution(0.1), body); const top = world.createCollider(R.ColliderDesc.cuboid(s.W * 0.38, (s.H - s.belt) / 2, (s.rr - s.rf) / 2 + 0.2).setTranslation(0, (s.H + s.belt) / 2, (s.rr + s.rf) / 2).setMass(1), body); if (s.cargo) { const [z0, z1, w, h] = s.cargo; world.createCollider(R.ColliderDesc.cuboid(w / 2 - 0.03, h / 2, (z1 - z0) / 2 - 0.03).setTranslation(0, s.deck + h / 2, (z0 + z1) / 2).setMass(1), body); } const e = { body, col, top, kin }; this.live.set(c, e); this.byHandle.set(body.handle, c); c.lv = null; return e;
  }
  drop(c) { const e = this.live.get(c); if (e) { this.byHandle.delete(e.body.handle); this.p.world.removeRigidBody(e.body); this.live.delete(c); } }
  update(focus) {
    for (const c of this.fleet.cars) { const near = Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) < 48 && c.mode !== 'driven' && !c.drive, e = this.live.get(c); if (near && !e) this.make(c); else if (!near && e) { this.drop(c); if (c.mode === 'loose') c.mode = 'parked'; } }
    for (const [c, e] of this.live) if (e.kin) { e.body.setNextKinematicTranslation(c.pos); e.body.setNextKinematicRotation(c.quat); }
  }
  /** Knocks a traffic car out of its lane and hands it to physics. */
  free(c) { if (c.mode !== 'traffic') return this.live.get(c)?.body; c.bump = Math.max(c.speed, 4); this.drop(c); c.stray = true; c.mode = 'loose'; c.brake = 1; const n = this.make(c), v = c.speed; n.body.setLinvel({ x: -Math.sin(c.yaw) * v, y: 0, z: -Math.cos(c.yaw) * v }, true); c.speed = 0; return n.body; }
  of(col) { const b = col.parent(), c = b && this.byHandle.get(b.handle); if (c?.mode === 'traffic') this.free(c); return c || null; }
  sync(driver, dt = 0) {
    for (const [c, e] of this.live) {
      if (e.kin) { if (driver && Math.abs(driver.speed) > 2 && this.touch(e, driver)) this.free(c); }
      else if (!e.body.isSleeping()) { const t = e.body.translation(), r = e.body.rotation(); c.pos.set(t.x, t.y, t.z); c.quat.set(r.x, r.y, r.z, r.w); if (c.mode === 'parked') c.mode = 'loose'; c.yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x)); const v = e.body.linvel(); c.speed = Math.hypot(v.x, v.z); if (dt > 0) this.damage?.jolt(c, e.body); }
    }
  }
  touch(e, d) { let hit = false; for (const a of d.colliders) this.p.world.contactPair(a, e.col, (m) => { if (m.numContacts() > 0) hit = true; }); return hit; }
}
export { Drive };
