import * as THREE from 'three';
const clamp = THREE.MathUtils.clamp;
/** A damped spring, stepped finely enough to stay stable at low frame rates. */
export class Spring { constructor(k, d) { this.x = 0; this.v = 0; this.k = k; this.d = d; } step(dt, to = 0) { for (let n = Math.ceil(dt / 0.008), h = dt / n, i = 0; i < n; i++) { this.v += (-(this.x - to) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; } }
// Smooth wandering between -1 and 1, for hands and breath that are never quite still.
const drift = (t, s) => Math.sin(t * 0.91 + s) * 0.5 + Math.sin(t * 2.17 + s * 2.3) * 0.3 + Math.sin(t * 4.73 + s * 5.1) * 0.2;

/** How a head or a camera operator really moves: steps, weight shifts, breath, landings, and the pull of a car. */
export class HeadCam {
  constructor() { const S = (k, d) => new Spring(k, d); this.s = { roll: S(70, 13), pitch: S(80, 12), dip: S(190, 17), jolt: S(260, 15), side: S(70, 12), push: S(46, 10), bump: S(150, 13), yaw: S(90, 14) }; this.ph = 0; this.k = 0; this.wind = 0; this.t = 0; this.pv = new THREE.Vector3(); this.a = new THREE.Vector3(); }
  accel(v, dt, x, z) { const k = Math.min(1, dt * 9); if (dt > 0) { const ax = clamp((v.x - this.pv.x) / dt, -30, 30), ay = clamp((v.y - this.pv.y) / dt, -30, 30), az = clamp((v.z - this.pv.z) / dt, -30, 30); this.a.x += (ax - this.a.x) * k; this.a.y += (ay - this.a.y) * k; this.a.z += (az - this.a.z) * k; } this.pv.set(v.x, v.y, v.z); const fx = -Math.sin(z), fz = -Math.cos(z); return { along: this.a.x * fx + this.a.z * fz, side: this.a.x * -fz + this.a.z * fx, up: this.a.y }; }
  /** On foot. Returns offsets along right / up / forward, and small rotations. */
  walk(dt, w, yaw, turn, amt, aim = 0) {
    this.t += dt; const S = this.s, v = w.vel, sp = w.grounded ? w.speed || 0 : 0, run = clamp((sp - 3.4) / 2.6, 0, 1), was = this.ph; this.k += (Math.min(1, sp / 2.4) - this.k) * Math.min(1, dt * 7); this.ph += (sp * dt * 6.2832) / (2.55 + run * 1.1); const calm = 1 - aim * 0.75, K = this.k * calm, A = this.accel(v, dt, 0, yaw), c = Math.cos(yaw), s = Math.sin(yaw), side = v.x * c - v.z * s;
    this.wind += (run - this.wind) * dt * (run > this.wind ? 0.12 : 0.07); if (Math.floor(was / Math.PI) !== Math.floor(this.ph / Math.PI) && sp > 0.5) { S.jolt.v -= (0.12 + 0.34 * run) * calm; S.pitch.v -= (0.05 + 0.16 * run) * calm; }
    if (w.landed) { S.dip.v -= 2.6 * w.landed; S.pitch.v -= 1.3 * w.landed; S.roll.v += (Math.random() - 0.5) * 0.7 * w.landed; w.landed = 0; } S.dip.step(dt); S.jolt.step(dt); const roll = S.roll.step(dt, clamp(-side * 0.0042 - turn * 0.006, -0.03, 0.03) * calm), pitch = S.pitch.step(dt, clamp(-A.along * 0.0011, -0.02, 0.02)), push = S.push.step(dt, clamp(-A.along * 0.0022, -0.05, 0.05));
    const p = this.ph, b = 0.45 + this.wind * 2.4, br = Math.sin(this.t * (1.35 + this.wind * 2.6)); return { x: (Math.sin(p) * (0.017 + 0.016 * run) * K + drift(this.t * 0.7, 1) * 0.004 * b * calm) * amt, y: ((Math.cos(p * 2) * -0.5 - 0.5) * (0.021 + 0.03 * run) * K + S.dip.x * 0.9 + S.jolt.x * 0.045 + br * 0.0032 * b) * amt, z: push * amt, roll: (roll + Math.sin(p) * (0.0032 + 0.006 * run) * K + drift(this.t * 0.5, 4) * 0.0012) * amt, pitch: (pitch * 0.35 + Math.cos(p * 2 + 0.7) * (0.0016 + 0.0036 * run) * K + br * 0.0011 * b * calm + drift(this.t * 0.6, 7) * 0.0012 * calm) * amt, yaw: (Math.sin(p + 0.5) * (0.0018 + 0.0046 * run) * K + drift(this.t * 0.55, 9) * 0.0014 * calm) * amt };
  }
  /** In a car: braking throws you forward, corners lean you out, the road shakes you. */
  drive(dt, v, yaw, speed, amt) { this.t += dt; const S = this.s, A = this.accel(v, dt, 0, yaw), g = clamp(A.side, -14, 14), l = clamp(A.along, -16, 12), buzz = clamp((Math.abs(speed) - 16) / 45, 0, 1); S.bump.v -= clamp(A.up, -20, 20) * dt * 1.6; S.dip.step(dt); S.jolt.step(dt); return { x: S.side.step(dt, -g * 0.0062) * amt, y: S.bump.step(dt) * 0.11 * amt + drift(this.t * 9, 2) * 0.0035 * buzz * amt, z: S.push.step(dt, -l * 0.0095) * amt, roll: (S.roll.step(dt, g * 0.0032) + drift(this.t * 6, 5) * 0.0011 * buzz) * amt, pitch: (S.pitch.step(dt, l * 0.0021) + drift(this.t * 8, 3) * 0.0013 * buzz) * amt, yaw: S.yaw.step(dt, g * 0.0016) * amt, buzz }; }
}
