import { CARS, torqueAt, tuneDefaults } from './carspecs.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const rotV = (q, x, y, z) => { const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; return { x: ix * q.w - iw * q.x - iy * q.z + iz * q.y, y: iy * q.w - iw * q.y - iz * q.x + ix * q.z, z: iz * q.w - iw * q.z - ix * q.y + iy * q.x }; };
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
/** Grip against slip: it builds, peaks, then falls away as the tyre starts to slide. 1 at the peak. */
const bite = (s) => (s < 1 ? s * (1.6 - 0.6 * s * s) : 1 - 0.24 * (1 - Math.exp(-(s - 1) * 0.7)));

/** Raycast-suspension car on a Rapier body. Each wheel spins on its own: the engine and brakes turn it, the road pushes back, and grip is shared between turning and pulling. */
export class Drive {
  constructor(R, world, type, pos, quat, soft = false, tune = null) {
    const s = (this.spec = CARS[type]); this.type = type; this.R = R; this.world = world; this.tune = tune || tuneDefaults();
    const b = R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(quat).setCanSleep(false).setLinearDamping(0.01).setAngularDamping(0.3).setCcdEnabled(true);
    this.body = world.createRigidBody(b);
    // The solid box sits above the wheels; mass is placed low, where engine and floor are.
    this.power = this.boost = this.gripMul = this.high = 1; const lower = R.ColliderDesc.cuboid(...this.half(soft)).setTranslation(0, (s.belt + s.clear + 0.12) / 2, 0).setDensity(0).setFriction(0.25).setRestitution(0.12);
    const upper = R.ColliderDesc.cuboid(s.W * 0.38, (s.H - s.belt) / 2, (s.rr - s.rf) / 2 + 0.2).setTranslation(0, (s.H + s.belt) / 2, (s.rr + s.rf) / 2).setDensity(0).setFriction(0.3);
    this.colliders = [world.createCollider(lower, this.body), world.createCollider(upper, this.body)]; if (s.cargo) { const [z0, z1, w, h] = s.cargo; this.colliders.push(world.createCollider(R.ColliderDesc.cuboid(w / 2 - 0.03, h / 2, (z1 - z0) / 2 - 0.03).setTranslation(0, s.deck + h / 2, (z0 + z1) / 2).setDensity(0).setFriction(0.3), this.body)); }
    this.travel = s.travel || 0.24; const x = s.bike ? 0.1 : s.W / 2 - 0.13 + (s.track || 0); this.track = x * 2;
    this.wheels = [[-x, -s.wb / 2], [x, -s.wb / 2], [-x, s.wb / 2], [x, s.wb / 2]].map(([wx, wz], i) => ({ x: wx, z: wz, front: i < 2, comp: 0.1, spin: 0, omega: 0, load: 0, slip: 0, ground: false, y: s.r, toe: 0, ox: 0, oz: 0, gone: false, flat: false }));
    this.gear = 1; this.rpm = 850; this.steer = 0; this.throttle = 0; this.speed = 0; this.manual = false; this.shiftT = 0; this.wet = 0; this.slip = 0; this.impact = 0; this.brakeOn = false; this.lastV = { x: 0, y: 0, z: 0 }; this.lean = 0; this.tank = 1; this.nitro = 0; this.weigh();
  }
  /** Mass and balance; called again when the workshop changes the weight. */
  weigh() {
    const s = this.spec, m = (this.mass = s.mass * this.tune.weight), k = 1.1, hy = (s.H - s.clear) / 2; this.body.setAdditionalMassProperties(m, { x: 0, y: s.lift ? s.r + 0.15 : s.bike ? 0.42 : s.clear + hy * (s.heavy ? 0.36 : 0.4), z: s.drive === 'front' ? -0.18 : s.sport > 1 ? 0.14 : 0.02 }, { x: (m * k * (s.H ** 2 + s.L ** 2)) / 12, y: (m * k * (s.W ** 2 + s.L ** 2)) / 12, z: (m * 1.35 * (s.H ** 2 + s.W ** 2)) / 12 }, { x: 0, y: 0, z: 0, w: 1 }, true);
  }
  get layout() { return this.tune.drive === 'stock' ? this.spec.drive : this.tune.drive; }
  // With crash damage on, only a strong inner box is solid; the crumple zone around it belongs to the damage system.
  half(soft) { const s = this.spec, h = (s.belt - s.clear - 0.12) / 2; return soft && !s.bike ? [s.W / 2 - 0.16, h, s.L * 0.34] : [s.W / 2 - 0.04, h, s.L / 2 - 0.05]; }
  setSoft(soft) { const [x, y, z] = this.half(soft); this.colliders[0].setHalfExtents({ x, y, z }); }
  shift(d) { if (this.shiftT <= 0) { this.gear = clamp(this.gear + d, -1, this.spec.gears.length); this.shiftT = this.spec.sport > 1 ? 0.09 : this.spec.heavy ? 0.4 : 0.2; } }
  step(dt, inp) {
    const { body, spec: s, R, tune: U } = this, p = body.translation(), q = body.rotation(), v = body.linvel(), w = body.angvel(), com = body.worldCom(), g = 9.81, M = this.mass;
    const up = rotV(q, 0, 1, 0), fwd = rotV(q, 0, 0, -1), right = rotV(q, 1, 0, 0), vf = dot(v, fwd), vr = dot(v, right); this.speed = vf; const sp = Math.abs(vf);
    { const dv = Math.hypot(v.x - this.lastV.x, v.z - this.lastV.z); this.impact = Math.max(this.impact * 0.9, dv > 1.2 ? dv : 0); }
    // Steering tightens at speed. The front wheels also follow the slide a little, the way a wheel turns itself through loose hands.
    const most = Math.atan(((s.bike ? 1.05 : 1.3) * s.grip * U.grip * g * s.wb) / Math.max(1, sp * sp)), full = ((s.steer * U.steer * Math.PI) / 180) / (1 + sp * sp * 0.0024 + sp * 0.02), lim = U.assist || s.bike ? Math.min(full, most * U.steer) : full, drift = sp > 6 ? clamp(Math.atan2(vr, sp), -0.6, 0.6) : 0, help = s.bike ? 0 : U.assist ? 0.62 : 0.35, target = clamp(-inp.steer * lim - drift * help, -0.75, 0.75), rate = dt * (inp.steer ? 2.4 : 3.4); if (s.bike) this.ride(dt, inp, sp, vf, full); else this.steer += clamp(target - this.steer, -rate, rate);
    // One pedal goes forward, one brakes and then reverses, in automatic.
    let gas = inp.gas * (s.bike && sp > 9 ? 1 - 0.45 * Math.min(1, Math.abs(this.lean) / 0.8) : 1), brake = inp.brake; this.shiftT -= dt;
    if (!this.manual) { if (brake > 0.05 && vf < 1 && gas < 0.05) { this.gear = -1; } else if (gas > 0.05 && this.gear < 1 && vf > -1.5) this.gear = 1; if (this.gear < 0) { const t = gas; gas = brake; brake = t; } }
    this.throttle += clamp(gas - this.throttle, -dt * 8, dt * 5);
    const lay = this.layout, final = s.final / U.top, ratio = this.gear === 0 ? 0 : (this.gear < 0 ? -3.4 : s.gears[this.gear - 1]) * final, driven = this.wheels.filter((k) => !k.gone && (lay === 'all' || (lay === 'front') === k.front)), nd = Math.max(1, driven.length), wr = driven.reduce((a, k) => a + k.omega, 0) / nd;
    const link = Math.abs(wr * ratio) * 9.549, free = 850 + this.throttle * (s.redline - 900), slipClutch = this.gear !== 0 && link < 1900 ? Math.max(link, 850 + this.throttle * 1700) : link, want = this.gear === 0 || this.shiftT > 0 ? free : slipClutch;
    this.rpm += (clamp(want, 850, s.redline * 1.03) - this.rpm) * Math.min(1, dt * 14);
    const road = Math.abs((vf / s.r) * ratio) * 9.549; // shift on road speed, so wheelspin can't fool the gearbox
    if (!this.manual && this.gear > 0 && this.shiftT <= 0) { if (road > s.redline * (0.62 + 0.32 * this.throttle) && this.gear < s.gears.length && sp > 3) this.shift(1); else if (this.gear > 1 && road < s.redline * (0.26 + 0.2 * this.throttle)) this.shift(-1); }
    const nos = U.nitro && inp.sprint && gas > 0.5 && this.tank > 0; this.nitro += ((nos ? 1 : 0) - this.nitro) * Math.min(1, dt * 9); this.tank = clamp(this.tank + (nos ? -dt / 5 : dt / 14), 0, 1);
    let tq = this.shiftT > 0 || this.gear === 0 ? 0 : torqueAt(s, this.rpm) * this.throttle * ratio * 0.88 * this.power * this.boost * this.high * U.power * (1 + this.nitro * 0.9); if (this.rpm >= s.redline || (this.gear < 0 && vf < (s.bike ? -3.5 : -11))) tq = 0;
    const engBrake = this.gear !== 0 && this.throttle < 0.05 ? Math.abs(ratio) * 9 : 0, parked = gas < 0.03 && brake < 0.03 && sp < 0.6, spinI = (1.1 + s.r * s.r * (s.heavy ? 26 : s.lift ? 14 : 9)) * (s.bike ? 0.35 : 1);
    this.brakeOn = brake > 0.05 || inp.hand > 0.1; this.slip = 0; let onGround = 0;
    const sprung = (M * g) / 4, sag = s.lift ? 0.16 : 0.105, K = (sprung / sag) * s.spring * U.stiff, Cc = 2 * Math.sqrt((K * M) / 4) * s.damp * U.damp, anc = s.r + this.travel + clamp(U.height, -0.1, 0.5);
    const comps = this.wheels.map((k) => k.comp), down = (s.aero || (s.sport ? 0.7 : 0.35)) * U.down * sp * sp * 0.25;
    this.wheels.forEach((k, i) => {
      if (k.gone) { k.ground = false; k.comp = k.load = k.slip = 0; return; }
      const o = rotV(q, k.x + k.ox, anc, k.z + k.oz), from = { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z }, max = anc + 0.1, ray = new R.Ray(from, { x: -up.x, y: -up.y, z: -up.z });
      const hit = this.world.castRayAndGetNormal(ray, max, true, undefined, undefined, undefined, body), sd = i % 2 ? 1 : -1, isDriven = driven.includes(k), rad = s.r * (k.flat ? 0.88 : 1);
      // Differential: mostly open, with enough lock that one spinning wheel doesn't strand the car.
      const twin = this.wheels[i ^ 1], lock = isDriven && twin && !twin.gone ? (twin.omega - k.omega) * spinI * (s.sport ? 5 : 2.4) : 0, drive = isDriven ? tq / nd + lock : 0, hand = inp.hand > 0.1 && !k.front;
      const bal = k.front ? U.balance * 2.2 : (1 - U.balance) * 1.75, brakeT = brake * s.brake * U.brake * sprung * s.r * bal * 1.15 + (hand ? sprung * s.r * 2.6 : 0) + (isDriven ? engBrake / nd : 0) + (parked ? sprung * s.r * 0.6 : 0);
      if (!hit) { k.ground = false; k.comp = 0; k.load = 0; k.y += (s.r - 0.1 - k.y) * Math.min(1, dt * 10); k.omega += (drive / spinI) * dt; const b = (brakeT / spinI) * dt; k.omega = Math.abs(k.omega) < b ? 0 : k.omega - Math.sign(k.omega) * b; k.omega = clamp(k.omega * (1 - dt * 0.4), -320, 320); k.spin += k.omega * dt; k.slip = 0; return; }
      onGround++; const d = hit.timeOfImpact, n = hit.normal, comp = anc - d + sag - (k.flat ? 0.075 : 0), cv = (comp - k.comp) / dt, first = !k.ground; k.ground = true; k.y = s.r + (anc - d) - (k.flat ? 0.05 : 0);
      // Springs that stiffen near the end of their travel, dampers firmer on rebound, and a bar tying left to right.
      const stop = Math.max(0, comp - this.travel * 0.86), roll = (comps[i] - comps[i ^ 1]) * K * (s.bike ? 0 : s.sport ? 0.3 : 0.14); let load = clamp(K * comp + K * 6 * stop + Cc * (first ? 0 : clamp(cv, -3.5, 4)) * (cv < 0 ? 1.25 : 0.8) + roll + down, 0, sprung * 6); k.comp = comp; k.load = load;
      const c = { x: from.x - up.x * d, y: from.y - up.y * d, z: from.z - up.z * d }; body.applyImpulseAtPoint({ x: n.x * load * dt, y: n.y * load * dt, z: n.z * load * dt }, c, true);
      // Ackermann: the inner wheel turns tighter than the outer one.
      const base = k.front ? this.steer : 0, st = (k.front && Math.abs(base) > 0.01 ? Math.atan(s.wb / (s.wb / Math.tan(base) + (sd * this.track) / 2)) : base) + k.toe, f0 = rotV(q, -Math.sin(st), 0, -Math.cos(st)), side = norm(cross(f0, n)), f = norm(cross(n, side)), rc = { x: c.x - com.x, y: c.y - com.y, z: c.z - com.z }, wv = cross(w, rc), pv = { x: v.x + wv.x, y: v.y + wv.y, z: v.z + wv.z }, vl = dot(pv, f), vs = dot(pv, side);
      // Tyres lose efficiency as they are loaded, so weight moving across the car costs grip.
      const mu = s.grip * U.grip * this.gripMul * (k.flat ? 0.5 : 1) * (1 - 0.32 * this.wet) * clamp(1.08 - 0.1 * (load / sprung - 0.2), 0.62, 1.1), cap = mu * load * dt * (s.bike && isDriven ? 1.6 : 1), share = M / 4;
      k.omega += (drive / spinI) * dt; { const b = (brakeT / spinI) * dt * (U.assist && !hand && brake > 0.1 && sp > 3 && Math.abs(k.omega) * rad < sp * 0.86 ? 0.12 : 1); k.omega = Math.abs(k.omega) < b ? 0 : k.omega - Math.sign(k.omega) * b; }
      const gap = k.omega * rad - vl, need = gap / ((rad * rad) / spinI + 1 / share); // the push that would bring wheel and road to the same speed
      const ref = Math.max(2.4, Math.abs(vl)), sx = Math.abs(gap) / ref / 0.12, sy = Math.abs(Math.atan2(vs, ref)) / 0.135, slip = Math.hypot(sx, sy), hold = cap * bite(slip), fx = slip > 1e-4 ? sx / slip : 0, fy = slip > 1e-4 ? sy / slip : 0;
      let lon = clamp(need, -cap, cap), lat = -clamp(vs * share * (s.bike ? 0.12 : 0.7), -cap, cap); if (slip > 0.35 || Math.hypot(lon, lat) > hold) { const Lx = hold * Math.max(fx, 0.02), Ly = hold * Math.max(fy, 0.02); lon = clamp(lon, -Math.max(Lx, slip < 1 ? Math.sqrt(Math.max(0, cap * cap - lat * lat)) * 0.5 : 0), Math.max(Lx, slip < 1 ? Math.sqrt(Math.max(0, cap * cap - lat * lat)) * 0.5 : 0)); lat = clamp(lat, -Ly, Ly); const t = Math.hypot(lon, lat); if (t > cap) { lon *= cap / t; lat *= cap / t; } }
      if (U.assist && isDriven && gap * Math.sign(drive) > 3.2 && !hand && Math.abs(vs) < 3) k.omega -= (gap - 3.2 * Math.sign(gap)) / rad * 0.12; // gentle traction control
      k.omega = clamp(k.omega - (lon * rad) / spinI, -320, 320); lon -= load * (0.012 + (k.flat ? 0.12 : 0)) * dt * Math.sign(vl) * Math.min(1, Math.abs(vl)); k.spin += k.omega * dt;
      k.slip = clamp(Math.max(Math.abs(vs) - 1.4, 0) / 5 + Math.max(0, Math.abs(gap) - 2.2) / 7, 0, 1); this.slip = Math.max(this.slip, k.slip); k.at = c;
      const lift = (s.lift ? 0.6 : s.heavy ? 0.5 : s.bike ? 0.72 : s.H > 1.7 ? 0.36 : 0.12) * Math.max(0, dot({ x: com.x - c.x, y: com.y - c.y, z: com.z - c.z }, up)), ap = { x: c.x + up.x * lift, y: c.y + up.y * lift, z: c.z + up.z * lift };
      if (s.bike) { const lp = { x: c.x + up.x * lift * 0.5, y: c.y + up.y * lift * 0.5, z: c.z + up.z * lift * 0.5 }; body.applyImpulseAtPoint({ x: side.x * lat, y: side.y * lat, z: side.z * lat }, ap, true); body.applyImpulseAtPoint({ x: f.x * lon, y: f.y * lon, z: f.z * lon }, lp, true); } // forks dive, the back squats
      else body.applyImpulseAtPoint({ x: side.x * lat + f.x * lon, y: side.y * lat + f.y * lon, z: side.z * lat + f.z * lon }, ap, true);
    });
    const vv = Math.hypot(v.x, v.y, v.z), dr = (s.heavy ? 1.6 : s.bike ? 0.2 : 0.42) * vv * dt; body.applyImpulse({ x: -v.x * dr, y: -v.y * dr * 0.3 - (onGround ? sp * sp * 0.12 * U.down * dt : 0), z: -v.z * dr }, true);
    // Stability help: once the tail is well out and nobody asked for it, lean against the spin. Turn it off in the workshop.
    if (U.assist && !s.bike && onGround > 1 && !(inp.hand > 0.1) && sp > 5) { const yr = dot(w, up), ask = (vf * Math.tan(this.steer)) / s.wb, lim2 = (s.grip * U.grip * 9.81) / Math.max(sp, 5), over = yr - clamp(ask, -lim2, lim2); if (Math.abs(over) > 0.18) { const t = -clamp(over - Math.sign(over) * 0.18, -1.5, 1.5) * M * s.L * s.L * 0.4 * dt; body.applyTorqueImpulse({ x: up.x * t, y: up.y * t, z: up.z * t }, true); this.throttle *= 1 - Math.min(0.5, Math.abs(over) * 0.4) * dt * 12; } }
    if (s.bike && onGround && up.y > 0.35) {
      // A bike goes where it is pointed: the rider holds the turn and catches slides. The handbrake lets the tail go.
      const back = gas > 0.7 ? Math.max(this.wheels[2].slip, this.wheels[3].slip) : 0, // too much throttle and the tail steps out
         hold = inp.hand > 0.1 ? 0.25 : 1 - 0.4 * back, ask = this.turn * (1 + (inp.hand > 0.1 ? 0.55 : 0.3 * back)), yaw = (ask - w.y) * M * 0.45 * Math.min(1, dt * 14) * hold, most2 = M * g * 1.15 * s.grip * U.grip * this.gripMul * (1 - 0.32 * this.wet) * dt, slide = clamp(-vr * M * Math.min(1, dt * 10) * hold, -most2, most2); body.applyTorqueImpulse({ x: 0, y: yaw, z: 0 }, true); body.applyImpulse({ x: right.x * slide, y: 0, z: right.z * slide }, true);
      // Wheelie: pull the front up to a balance point and hold it there. Let go and it comes down gently.
      const pitch = Math.asin(clamp(fwd.y, -1, 1)), pr = dot(w, right), up2 = inp.slow && gas > 0.1 && this.gear > 0 && vf > 1.5, over = inp.slow && inp.brake > 0.5 && vf > 4; this.wheelie = clamp((this.wheelie || 0) + (up2 ? dt * 1.7 : -dt * (inp.brake > 0.1 ? 3.2 : 1.5)), 0, 0.72); this.stoppie = clamp((this.stoppie || 0) + (over ? dt * 1.4 : -dt * 2.4), 0, 0.34);
      if (this.stoppie > 0.01) { const t = (-M * g * s.wb * 0.5 * Math.cos(pitch) + (-this.stoppie - pitch) * M * 42 - pr * M * 9) * dt; body.applyTorqueImpulse({ x: right.x * t, y: right.y * t, z: right.z * t }, true); } // and the other way round: nose down, tail up
      else if (this.wheelie > 0.01) { const t = (M * g * s.wb * 0.5 * Math.cos(pitch) + (this.wheelie - pitch) * M * 42 - pr * M * 9) * dt; body.applyTorqueImpulse({ x: right.x * t, y: right.y * t, z: right.z * t }, true); }
    }
    // In the air the rider keeps the bike level and pointing where it is going.
    if (s.bike && !onGround && up.y > 0.2) { const pitch = Math.asin(clamp(fwd.y, -1, 1)), want = clamp(Math.atan2(v.y, Math.max(4, sp)) * 0.6, -0.35, 0.45) + 0.45 * (inp.gas - inp.brake), t = ((want - pitch) * 26 - dot(w, right) * 7) * M * 0.3 * dt; body.applyTorqueImpulse({ x: right.x * t, y: right.y * t - w.y * M * 0.4 * dt, z: right.z * t }, true); }
    this.down = s.bike && up.y < 0.5 && sp < 3 ? (this.down || 0) + dt : 0; if (this.down > 1) { this.down = 0; this.upright(); }
    if (s.bike && up.y > 0.35) { // the rider holds the lean they asked for; past a point there's no saving it
      const flat = norm(cross(fwd, { x: 0, y: 1, z: 0 })), roll = Math.atan2(dot(up, flat), up.y), err = -(onGround ? this.lean : this.lean * 0.4) - roll, rr = dot(w, fwd) + (onGround ? this.roll || 0 : 0), t = (err * 130 - rr * 20) * M * 0.12 * dt; this.tilt = -roll; body.applyTorqueImpulse({ x: fwd.x * t, y: fwd.y * t, z: fwd.z * t }, true);
    }
    if ((!onGround || up.y < 0.4) && inp.reset) this.upright(); this.lastV = { x: v.x, y: v.y, z: v.z }; this.onGround = onGround;
  }
  /** Two wheels turn because they lean. The bars ask for a lean, the bike rolls into it (slower the faster it goes, as the wheels act like gyroscopes), and the lean makes the turn. Braking uses up grip, so it stands the bike up and runs it wide. */
  ride(dt, inp, sp, vf, full) {
    const s = this.spec, g = 9.81, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; this.bar = (this.bar || 0) + clamp(inp.steer - (this.bar || 0), -dt * 7, dt * 7); this.lon = (this.lon || 0) + ((vf - (this.was ?? vf)) / dt - (this.lon || 0)) * Math.min(1, dt * 9); this.was = vf;
    const mu = 1.05 * s.grip * this.tune.grip * this.gripMul * (1 - 0.32 * this.wet), used = Math.min(0.85, Math.abs(this.lon) / (g * mu * 1.15)), most = Math.min(Math.atan(mu * Math.sqrt(1 - used * used)), s.lean || 1), quick = ease(3, 12, sp), want = -Math.sign(this.bar) * Math.abs(this.bar) ** 1.2 * most * quick, k = (s.lean ? 6 : 8.4) / (1 + sp * 0.013) * (inp.steer ? 1 : 1.12), real = (this.lean + (this.tilt ?? this.lean)) / 2;
    this.roll = (this.roll || 0) + ((want - this.lean) * k * k - (this.roll || 0) * 2 * k) * dt; this.lean += this.roll * dt; const by = Math.max(1.5, sp), slow = (vf * Math.tan(-this.bar * full)) / s.wb; this.turn = clamp(slow * (1 - quick) + quick * Math.sign(vf) * (g * Math.tan(clamp(real, -1, 1))) / by, -1.9, 1.9);
    this.steer = clamp(quick < 1 ? -this.bar * full * (1 - quick) + quick * Math.atan((this.turn * s.wb) / by) : Math.atan((this.turn * s.wb) / by), -0.7, 0.7) - 0.008 * this.roll * quick; // a touch of opposite bar starts and ends every lean
  }
  upright() {
    this.lean = this.roll = this.tilt = 0; const p = this.body.translation(), q = this.body.rotation(), f = rotV(q, 0, 0, -1), a = Math.atan2(-f.x, -f.z); this.body.setTranslation({ x: p.x, y: p.y + 0.6, z: p.z }, true); this.body.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
  dispose() { this.world.removeRigidBody(this.body); }
}
