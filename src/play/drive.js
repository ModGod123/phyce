import { CARS, torqueAt } from './carspecs.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const rotV = (q, x, y, z) => { const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; return { x: ix * q.w - iw * q.x - iy * q.z + iz * q.y, y: iy * q.w - iw * q.y - iz * q.x + ix * q.z, z: iz * q.w - iw * q.z - ix * q.y + iy * q.x }; };
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

/** Raycast-suspension car on a Rapier body: springs, dampers, a friction circle per tyre, engine, gearbox and drag. */
export class Drive {
  constructor(R, world, type, pos, quat, soft = false) {
    const s = (this.spec = CARS[type]); this.type = type; this.R = R; this.world = world;
    const b = R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(quat).setCanSleep(false).setLinearDamping(0.02).setAngularDamping(0.35).setCcdEnabled(true);
    this.body = world.createRigidBody(b); const hy = (s.H - s.clear) / 2;
    // The solid box sits above the wheels; mass is placed low, where engine and floor are.
    this.power = this.boost = this.gripMul = 1; const lower = R.ColliderDesc.cuboid(...this.half(soft)).setTranslation(0, (s.belt + s.clear + 0.12) / 2, 0).setDensity(0).setFriction(0.25).setRestitution(0.12);
    const upper = R.ColliderDesc.cuboid(s.W * 0.38, (s.H - s.belt) / 2, (s.rr - s.rf) / 2 + 0.2).setTranslation(0, (s.H + s.belt) / 2, (s.rr + s.rf) / 2).setDensity(0).setFriction(0.3);
    this.colliders = [world.createCollider(lower, this.body), world.createCollider(upper, this.body)];
    const m = s.mass, k = 1.1; this.body.setAdditionalMassProperties(m, { x: 0, y: s.clear + hy * 0.42, z: s.drive === 'front' ? -0.18 : 0.02 }, { x: (m * k * (s.H ** 2 + s.L ** 2)) / 12, y: (m * k * (s.W ** 2 + s.L ** 2)) / 12, z: (m * 1.35 * (s.H ** 2 + s.W ** 2)) / 12 }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.travel = 0.24; const x = s.W / 2 - 0.13;
    this.wheels = [[-x, -s.wb / 2], [x, -s.wb / 2], [-x, s.wb / 2], [x, s.wb / 2]].map(([wx, wz], i) => ({ x: wx, z: wz, front: i < 2, comp: 0.1, spin: 0, omega: 0, load: 0, slip: 0, ground: false, y: s.r, toe: 0, ox: 0, oz: 0, gone: false, flat: false }));
    this.gear = 1; this.rpm = 850; this.steer = 0; this.throttle = 0; this.speed = 0; this.manual = false; this.shiftT = 0; this.wet = 0; this.slip = 0; this.impact = 0; this.brakeOn = false; this.lastV = { x: 0, y: 0, z: 0 };
  }
  // With crash damage on, only a strong inner box is solid; the crumple zone around it belongs to the damage system.
  half(soft) { const s = this.spec, h = (s.belt - s.clear - 0.12) / 2; return soft ? [s.W / 2 - 0.16, h, s.L * 0.34] : [s.W / 2 - 0.04, h, s.L / 2 - 0.05]; }
  setSoft(soft) { const [x, y, z] = this.half(soft); this.colliders[0].setHalfExtents({ x, y, z }); }
  shift(d) { if (this.shiftT <= 0) { this.gear = clamp(this.gear + d, -1, this.spec.gears.length); this.shiftT = 0.18; } }
  step(dt, inp) {
    const { body, spec: s, R } = this, p = body.translation(), q = body.rotation(), v = body.linvel(), w = body.angvel(), com = body.worldCom(), g = 9.81;
    const up = rotV(q, 0, 1, 0), fwd = rotV(q, 0, 0, -1), vf = dot(v, fwd); this.speed = vf; const sp = Math.abs(vf);
    { const dv = Math.hypot(v.x - this.lastV.x, v.z - this.lastV.z); this.impact = Math.max(this.impact * 0.9, dv > 1.2 ? dv : 0); }
    // Steering tightens at speed and eases toward the input, as real hands would.
    const lim = (s.steer * Math.PI / 180) / (1 + sp * sp * 0.0028 + sp * 0.022), target = -inp.steer * lim; this.steer += clamp(target - this.steer, -dt * 2.6, dt * 2.6);
    // One pedal goes forward, one brakes and then reverses, in automatic.
    let gas = inp.gas, brake = inp.brake; this.shiftT -= dt;
    if (!this.manual) {
      if (brake > 0.05 && vf < 1 && gas < 0.05) { this.gear = -1; } else if (gas > 0.05 && this.gear < 1 && vf > -1.5) this.gear = 1;
      if (this.gear < 0) { const t = gas; gas = brake; brake = t; }
    }
    this.throttle += clamp(gas - this.throttle, -dt * 7, dt * 5);
    const ratio = this.gear === 0 ? 0 : (this.gear < 0 ? -3.4 : s.gears[this.gear - 1]) * s.final, driven = this.wheels.filter((k) => s.drive === 'all' || (s.drive === 'front') === k.front), wr = driven.reduce((a, k) => a + k.omega, 0) / driven.length;
    const link = Math.abs(wr * ratio) * 9.549, free = 850 + this.throttle * (s.redline - 900), slipClutch = this.gear !== 0 && link < 1900 ? Math.max(link, 850 + this.throttle * 1700) : link, want = this.gear === 0 || this.shiftT > 0 ? free : slipClutch;
    this.rpm += (clamp(want, 850, s.redline * 1.03) - this.rpm) * Math.min(1, dt * 14);
    const road = Math.abs((vf / s.r) * ratio) * 9.549; // shift on road speed, so wheelspin can't fool the gearbox
    if (!this.manual && this.gear > 0 && this.shiftT <= 0) { if (road > s.redline * (0.62 + 0.32 * this.throttle) && this.gear < s.gears.length && sp > 3) this.shift(1); else if (this.gear > 1 && road < s.redline * (0.26 + 0.2 * this.throttle)) this.shift(-1); }
    let tq = this.shiftT > 0 || this.gear === 0 ? 0 : torqueAt(s, this.rpm) * this.throttle * ratio * 0.88 * this.power * this.boost; if (this.rpm >= s.redline || (this.gear < 0 && vf < -11)) tq = 0;
    const engBrake = this.gear !== 0 && this.throttle < 0.05 ? Math.abs(ratio) * 9 : 0, parked = gas < 0.03 && brake < 0.03 && sp < 0.6;
    this.brakeOn = brake > 0.05 || inp.hand > 0.1; this.slip = 0; let onGround = 0;
    const sprung = (s.mass * g) / 4, K = (sprung / 0.105) * s.spring, Cc = 2 * Math.sqrt(K * s.mass / 4) * s.damp, anc = s.r + this.travel; // spring sized so the car settles 10 cm in
    const comps = this.wheels.map((k) => k.comp);
    this.wheels.forEach((k, i) => {
      if (k.gone) { k.ground = false; k.comp = k.load = k.slip = 0; return; }
      const o = rotV(q, k.x + k.ox, anc, k.z + k.oz), from = { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z }, max = anc + 0.1, ray = new R.Ray(from, { x: -up.x, y: -up.y, z: -up.z });
      const hit = this.world.castRayAndGetNormal(ray, max, true, undefined, undefined, undefined, body), inertia = 1.4;
      const sd = i % 2 ? 1 : -1; let drive = driven.includes(k) ? tq / driven.length : 0;
      if (!hit) { k.ground = false; k.comp = 0; k.load = 0; k.y += (s.r - 0.1 - k.y) * Math.min(1, dt * 10); k.omega += (drive / inertia) * dt * 0.4; k.omega *= 1 - dt * (inp.hand && !k.front ? 9 : 0.6); k.spin += k.omega * dt; k.slip = 0; return; }
      onGround++; const d = hit.timeOfImpact, n = hit.normal, comp = anc - d + 0.105 - (k.flat ? 0.075 : 0), cv = (comp - k.comp) / dt; const first = !k.ground; k.ground = true; k.y = s.r + (anc - d) - (k.flat ? 0.05 : 0);
      const roll = (comps[i] - comps[i ^ 1]) * K * 0.35; let load = clamp(K * comp + Cc * (first ? 0 : clamp(cv, -4, 4)) + roll, 0, sprung * 5); k.comp = comp; k.load = load;
      const c = { x: from.x - up.x * d, y: from.y - up.y * d, z: from.z - up.z * d }; body.applyImpulseAtPoint({ x: n.x * load * dt, y: n.y * load * dt, z: n.z * load * dt }, c, true);
      const st = (k.front ? this.steer : 0) + k.toe, f0 = rotV(q, -Math.sin(st), 0, -Math.cos(st)), side = norm(cross(f0, n)), f = norm(cross(n, side)), rc = { x: c.x - com.x, y: c.y - com.y, z: c.z - com.z }, wv = cross(w, rc), pv = { x: v.x + wv.x, y: v.y + wv.y, z: v.z + wv.z }, vl = dot(pv, f), vs = dot(pv, side);
      const lock = inp.hand > 0.1 && !k.front, mu = s.grip * this.gripMul * (k.flat ? 0.5 : 1) * (1 - 0.32 * this.wet), slide = clamp((Math.abs(vs) - 1.6) / 6, 0, 1), cap = mu * load * (1 - 0.24 * slide) * dt;
      const share = s.mass / 4; let lat = -vs * share * (lock ? 0.35 : 0.62), lon = (drive / s.r) * dt; const rr = load * 0.013 * dt * Math.sign(vl) * Math.min(1, Math.abs(vl)); lon -= rr;
      const bt = (brake * s.brake * (k.front ? 1.25 : 0.8) * load * 1.02 + (lock ? load * 0.9 : 0) + (driven.includes(k) ? engBrake / s.r / driven.length : 0) + (parked ? load * 0.6 : 0)) * dt; lon -= clamp(vl * share, -bt, bt);
      const tot = Math.hypot(lat, lon), over = tot / Math.max(cap, 1e-6); if (over > 1) { const kf = lock ? 0.62 : 1; lat *= kf / over; lon /= over; }
      const spinning = over > 1.15 && drive !== 0 && Math.abs(drive / s.r * dt) > cap * 0.95; k.slip = clamp(Math.max(Math.abs(vs) - 1.2, 0) / 5 + (spinning ? 0.6 : 0) + (lock && sp > 2 ? 0.7 : 0) + (brake > 0.8 && over > 1.1 && sp > 4 ? 0.35 : 0), 0, 1); this.slip = Math.max(this.slip, k.slip); k.at = c;
      const omT = lock ? 0 : vl / s.r + (spinning ? Math.sign(drive) * 14 * this.throttle : 0); k.omega += (omT - k.omega) * Math.min(1, dt * 22); k.spin += k.omega * dt;
      const lift = 0.45 * Math.max(0, dot({ x: com.x - c.x, y: com.y - c.y, z: com.z - c.z }, up)), ap = { x: c.x + up.x * lift, y: c.y + up.y * lift, z: c.z + up.z * lift };
      body.applyImpulseAtPoint({ x: side.x * lat + f.x * lon, y: side.y * lat + f.y * lon, z: side.z * lat + f.z * lon }, ap, true);
    });
    const vv = Math.hypot(v.x, v.y, v.z), dr = 0.42 * vv * dt; body.applyImpulse({ x: -v.x * dr, y: -v.y * dr * 0.3 - (onGround ? sp * sp * 0.35 * dt : 0), z: -v.z * dr }, true);
    if (!onGround || up.y < 0.4) { const righting = inp.reset ? 1 : 0; if (righting) this.upright(); }
    this.lastV = { x: v.x, y: v.y, z: v.z }; this.onGround = onGround;
  }
  upright() { const p = this.body.translation(), q = this.body.rotation(), f = rotV(q, 0, 0, -1), a = Math.atan2(-f.x, -f.z); this.body.setTranslation({ x: p.x, y: p.y + 0.6, z: p.z }, true); this.body.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
  dispose() { this.world.removeRigidBody(this.body); }
}
