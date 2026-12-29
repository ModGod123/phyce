import * as THREE from 'three';
import { PART, partGeometry } from './carmesh.js';

import { LAT } from '../core/lattice.js';
export const [NX, NY, NZ] = LAT, NN = NX * NY * NZ, SLOTS = 40, TW = NN + 1;
export const crashDefaults = () => ({ on: true, soft: 1, resist: 1, elastic: 0.12, spread: 1, fragile: 1, glass: true, parts: true, wheels: true, engine: true, fire: true, crease: 1, shove: 1, hurt: 1, sparks: 1, cabin: 0.4 });
export const CRASH_RANGES = { soft: [0.2, 3], resist: [0.2, 4], elastic: [0, 1], spread: [0.5, 2.5], fragile: [0.2, 4], crease: [0, 2.5], shove: [0.2, 4], hurt: [0, 3], sparks: [0, 3], cabin: [0.05, 1.2] };
export const CRASH_PRESETS = { Realistic: {}, 'Glass cannon': { soft: 1.7, resist: 0.7, fragile: 3 }, Tank: { soft: 0.35, resist: 3.2, fragile: 0.35 }, 'Demolition derby': { soft: 1.2, resist: 1.4, fragile: 0.7, shove: 1.6, hurt: 0.25, fire: false, sparks: 2 }, Jelly: { crease: 0, soft: 2.2, resist: 0.5, elastic: 0.92, spread: 1.9, parts: false, wheels: false, fire: false }, 'Paper car': { soft: 3, resist: 0.3, fragile: 4, spread: 1.4 } };

const idx = (i, j, k) => k * NX * NY + j * NX + i, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BEAMS = []; for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 0], [0, 1, 1], [0, 1, -1], [1, 0, 1], [1, 0, -1]]) { const x = i + a, y = j + b, z = k + c; if (x >= 0 && x < NX && y >= 0 && y < NY && z >= 0 && z < NZ) BEAMS.push(idx(i, j, k), idx(x, y, z)); }
const rot = (q, x, y, z, o = {}) => { const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; o.x = ix * q.w - iw * q.x - iy * q.z + iz * q.y; o.y = iy * q.w - iw * q.y - iz * q.x + ix * q.z; o.z = iz * q.w - iw * q.z - ix * q.y + iy * q.x; return o; };
const unrot = (q, x, y, z, o = {}) => rot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, x, y, z, o);

/** A cage of nodes joined by beams that fills the car. Beams stretched past their limit stay bent; the car's skin follows the cage. */
export class Lattice {
  constructor(s) {
    this.h = [s.W / 2, s.H, s.L / 2]; this.r0 = new Float32Array(NN * 3); this.stiff = new Float32Array(NN); for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const n = idx(i, j, k); this.r0.set([(i / (NX - 1) * 2 - 1) * this.h[0], j / (NY - 1) * this.h[1], (k / (NZ - 1) * 2 - 1) * this.h[2]], n * 3); const z = Math.abs((k / (NZ - 1)) * 2 - 1); this.stiff[n] = z < 0.5 ? 0.4 : 1; } // the passenger cell is stronger than nose and tail
    this.rest = this.r0.slice(); this.pos = this.r0.slice(); this.vel = new Float32Array(NN * 3); const B = BEAMS.length / 2; this.len = new Float32Array(B); for (let b = 0; b < B; b++) this.len[b] = this.dist(BEAMS[b * 2] * 3, BEAMS[b * 2 + 1] * 3); this.active = 0; this.total = 0;
  }
  dist(a, b) { const p = this.pos; return Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]); }
  /** How far the metal at a point of the undamaged car has moved. */
  disp(x, y, z, o = [0, 0, 0]) {
    const gx = clamp(x / this.h[0] * 0.5 + 0.5, 0, 1) * (NX - 1), gy = clamp(y / this.h[1], 0, 1) * (NY - 1), gz = clamp(z / this.h[2] * 0.5 + 0.5, 0, 1) * (NZ - 1), i = Math.min(NX - 2, gx | 0), j = Math.min(NY - 2, gy | 0), k = Math.min(NZ - 2, gz | 0), fx = gx - i, fy = gy - j, fz = gz - k; o[0] = o[1] = o[2] = 0;
    for (let c = 0; c < 8; c++) { const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? fz : 1 - fz), n = idx(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)) * 3; for (let a = 0; a < 3; a++) o[a] += w * (this.pos[n + a] - this.r0[n + a]); } return o;
  }
  push(x, y, z, dx, dy, dz, r) {
    const p = this.pos, R = 1 / (r * r); for (let n = 0; n < NN; n++) { const a = n * 3, ex = p[a] - x, ey = p[a + 1] - y, ez = p[a + 2] - z, w = Math.exp(-(ex * ex + ey * ey + ez * ez) * R) * (this.stiff[n] < 1 ? this.keep ?? 0.4 : 1); if (w < 0.01) continue; p[a] += dx * w; p[a + 1] += dy * w; p[a + 2] += dz * w; } this.active = 0.8;
  }
  step(dt, cfg) {
    if (this.active <= 0) return false; this.active -= dt; this.keep = cfg.cabin; const { pos: p, vel: v, rest: r, r0, len } = this, el = cfg.elastic, damp = Math.exp(-dt * (16 - 14.5 * el)), K = 260 + 500 * el; if (el > 0.5) this.active = Math.max(this.active, 0);
    for (let a = 0; a < NN * 3; a++) { v[a] = (v[a] + (r[a] - p[a]) * K * dt) * damp; p[a] += v[a] * dt; }
    for (let it = 0; it < 3; it++) for (let b = 0; b < len.length; b++) { const A = BEAMS[b * 2] * 3, B = BEAMS[b * 2 + 1] * 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.hypot(dx, dy, dz) || 1e-5, e = d - len[b], c = (e / d) * 0.22; p[A] += dx * c; p[A + 1] += dy * c; p[A + 2] += dz * c; p[B] -= dx * c; p[B + 1] -= dy * c; p[B + 2] -= dz * c; if (it > 1 && Math.abs(e) > len[b] * 0.03) len[b] += e * 0.6 * (1 - el); }
    let tot = 0; const lim = [this.h[0] * 0.8, this.h[1] * 0.55, this.h[2] * 0.62], keep = (1 - el) * 0.8; for (let a = 0; a < NN * 3; a++) { const l = lim[a % 3]; p[a] = clamp(p[a], r0[a] - l, r0[a] + l); const d = p[a] - r[a]; if (Math.abs(d) > 0.006) r[a] += d * keep; tot += Math.abs(p[a] - r0[a]); } this.total = tot / NN; return true;
  }
}

// Points on the skin that feel for walls, poles and other cars: [across, height, along] from -1..1, 0..1, -1..1.
const SKIN = []; for (const z of [-1, 1]) for (const y of [0.34, 0.52]) for (let i = 0; i <= 8; i++) SKIN.push([(i / 4 - 1) * 0.94, y, z]); for (const x of [-1, 1]) for (let i = 1; i < 11; i++) SKIN.push([x, 0.42, (i / 11) * 2 - 1]); for (const x of [-0.6, 0, 0.6]) for (const z of [-0.12, 0.18, 0.42]) SKIN.push([x, 1, z]); for (const x of [-0.7, 0.7]) for (const z of [-0.6, 0.8]) SKIN.push([x, 0.66, z]);

export class DamageSystem {
  constructor(phys, fleet, cfg, fx) { this.p = phys; this.fleet = fleet; this.cfg = cfg; this.fx = fx; this.rows = new Array(SLOTS).fill(null); this.data = new Float32Array(SLOTS * TW * 4); this.tex = new THREE.DataTexture(this.data, TW, SLOTS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.acc = 0; }
  /** Damage record for a car, made the first time something hits it. */
  of(c, near) {
    if (c.dmg) return c.dmg; let slot = this.rows.indexOf(null); if (slot < 0) { let far = -1; this.rows.forEach((o, k) => { if (o.mode === 'driven') return; const d = near ? o.pos.distanceTo(near) : 0; if (d > far) { far = d; slot = k; } }); this.repair(this.rows[slot]); }
    this.rows[slot] = c; const l = new Lattice(c.spec); this.data.set([l.h[0], l.h[1], l.h[2], 0], (slot * TW + NN) * 4); this.write(slot, l); return (c.dmg = { slot, lat: l, mask: 0, hinge: [0, 0, 0, 0], hv: [0, 0, 0, 0], loose: [0, 0, 0, 0], glass: [0, 0, 0, 0], gone: [0, 0, 0, 0], flat: [0, 0, 0, 0], hp: 1, burn: 0, fire: 0, smoke: 0, hits: 0, dead: false });
  }
  repair(c) { if (!c?.dmg) return; this.rows[c.dmg.slot] = null; c.dmg = null; if (c.drive) { c.drive.power = 1; c.drive.wheels.forEach((w) => { w.gone = w.flat = false; w.toe = 0; w.ox = w.oz = 0; }); } }
  write(slot, l) { const d = this.data, o = slot * TW * 4; for (let n = 0; n < NN; n++) for (let a = 0; a < 3; a++) d[o + n * 4 + a] = l.pos[n * 3 + a] - l.r0[n * 3 + a]; this.dirty = true; }
  toLocal(c, x, y, z) { return unrot(c.quat, x - c.pos.x, y - c.pos.y, z - c.pos.z); }

  /** World-space dent: used by other cars, bullets and blasts. */
  dent(c, at, dx, dy, dz, r = 0.5, body = null) { if (!this.cfg.on) return null; const q = body ? body.rotation() : c.quat, t = body ? body.translation() : c.pos, l = unrot(q, at.x - t.x, at.y - t.y, at.z - t.z), d = unrot(q, dx, dy, dz), m = this.of(c, at); m.lat.push(l.x, l.y, l.z, d.x * this.cfg.soft, d.y * this.cfg.soft, d.z * this.cfg.soft, r * this.cfg.spread); return m; }

  /** Runs every physics step for the driven car. Its skin gives way against what it hits and pushes back with a crush force, so a crash takes time and distance like a real one. */
  contact(c, dt, carOf) {
    const cfg = this.cfg, b = c.drive.body; if (c.dmg) c.dmg.lat.keep = cfg.cabin; const v = b.linvel(), sp = Math.hypot(v.x, v.y, v.z); if (!cfg.on || (sp < 0.35 && !(c.dmg?.lat.active > 0))) return; const { R, world } = this.p, s = c.spec, p = b.translation(), q = b.rotation(), h0 = s.clear + 0.24, cy = (s.H + h0) / 2, o = rot(q, 0, cy, 0);
    if (!world.intersectionWithShape({ x: p.x + o.x, y: p.y + o.y, z: p.z + o.z }, q, (c.box ||= new R.Cuboid(s.W / 2 + 0.08, (s.H - h0) / 2, s.L / 2 + 0.1)), undefined, undefined, undefined, b)) return;
    const w = b.angvel(), com = b.worldCom(), hits = [], l = c.dmg?.lat, tmp = [0, 0, 0];
    for (const [a, y, z] of SKIN) { let lx = a * s.W / 2, ly = y * s.H, lz = z * s.L / 2; if (l) { l.disp(lx, ly, lz, tmp); lx += tmp[0]; ly += tmp[1]; lz += tmp[2]; } const wp = rot(q, lx, ly, lz); wp.x += p.x; wp.y += p.y; wp.z += p.z; const pr = world.projectPoint(wp, false, undefined, undefined, undefined, b); if (!pr?.isInside) continue; const nx = pr.point.x - wp.x, ny = pr.point.y - wp.y, nz = pr.point.z - wp.z, d = Math.hypot(nx, ny, nz); if (d < 1e-4 || d > 1.2) continue; hits.push({ lx, ly, lz, wp, d, n: { x: nx / d, y: ny / d, z: nz / d }, col: pr.collider }); }
    if (!hits.length) return; const m = this.of(c), share = s.mass / hits.length, seen = new Map(); let worst = 0, at = null;
    // Asking about a traffic car swaps its body for a loose one. A car has two shapes, so note who owns each shape first and ask once per body.
    for (const k of hits) k.owner = k.col.parent()?.handle ?? -1; for (const k of hits) if (!seen.has(k.owner)) { const car = carOf(k.col), body = car ? this.fx.bodyOf(car) : k.col.parent(); seen.set(k.owner, { car, body: body && world.bodies.contains(body.handle) ? body : null }); }
    for (const k of hits) {
      const rx = k.wp.x - com.x, ry = k.wp.y - com.y, rz = k.wp.z - com.z, { car: other, body: ob } = seen.get(k.owner), dyn = ob?.isDynamic(), ov = ob ? ob.linvel() : { x: 0, y: 0, z: 0 }, pv = { x: v.x + w.y * rz - w.z * ry - ov.x, y: v.y + w.z * rx - w.x * rz - ov.y, z: v.z + w.x * ry - w.y * rx - ov.z }, close = -(pv.x * k.n.x + pv.y * k.n.y + pv.z * k.n.z);
      let give = 1; if (other) { give = 0.55; this.hitCar(other, k, Math.min(k.d, 0.3) * 0.75, close); }
      if (close > worst) { worst = close; at = k; } const n = unrot(q, k.n.x, k.n.y, k.n.z), D = Math.min(k.d, 0.35) * give * cfg.soft; if (close > 0.9 || k.d > 0.04) m.lat.push(k.lx, k.ly, k.lz, n.x * D, n.y * D, n.z * D, 0.44 * cfg.spread);
      if (close <= 0) continue; const J = Math.min(s.mass * 9.5 * cfg.resist * dt, close * share * 1.1), tx = pv.x + k.n.x * close, ty = pv.y + k.n.y * close, tz = pv.z + k.n.z * close, tl = Math.hypot(tx, ty, tz) || 1, F = Math.min(J * 0.35, tl * share * 0.3) / tl; b.applyImpulseAtPoint({ x: k.n.x * J - tx * F, y: (k.n.y * J - ty * F) * 0.6, z: k.n.z * J - tz * F }, k.wp, true); if (dyn) { const T = J * cfg.shove; ob.applyImpulseAtPoint({ x: -k.n.x * T, y: -k.n.y * T * 0.4, z: -k.n.z * T }, k.wp, true); }
    }
    if (worst > 2 && at) { m.hits = Math.max(m.hits, worst); this.fx.scrape(at.wp, worst, at.n); this.wear(c, worst); }
  }
  hitCar(c, k, depth, close) { if (close < 0.8) return; const m = this.dent(c, k.wp, -k.n.x * depth, -k.n.y * depth, -k.n.z * depth, 0.46, this.fx.bodyOf(c)); if (m) { m.quiet = 0.4; this.wear(c, close); } }
  /** Cars nobody is driving bend when their own speed changes suddenly. */
  jolt(c, body) { const v = body.linvel(), o = c.lv || v, dx = v.x - o.x, dy = v.y - o.y, dz = v.z - o.z, dv = Math.hypot(dx, dz); c.lv = { x: v.x, y: v.y, z: v.z }; if (!this.cfg.on || dv < 2.6 || dv > 60 || c.dmg?.quiet > 0) return; const d = unrot(body.rotation(), dx / dv, 0, dz / dv), s = c.spec, k = 1 / Math.max(Math.abs(d.x) / (s.W / 2), Math.abs(d.z) / (s.L / 2)), m = this.of(c), a = Math.min(0.5, (dv - 1.6) * 0.036) * this.cfg.soft; m.lat.push(-d.x * k, s.H * 0.42, -d.z * k, d.x * a, 0, d.z * a, 0.6 * this.cfg.spread); this.wear(c, dv); }

  /** Length lost from nose and tail, so a wrecked car's collision box is as short as it looks. */
  short(c) { if (!c.dmg) return [0, 0]; const s = c.spec, t = [0, 0, 0], a = (z) => { let m = 0; for (const x of [-0.7, 0, 0.7]) m += c.dmg.lat.disp(x * s.W / 2, 0.5, z, t)[2] / 3; return m; }; return [clamp(a(-s.L / 2), 0, 1.4), clamp(-a(s.L / 2), 0, 1.4)]; }

  // ── What the bending breaks
  mag(m, x, y, z) { const d = m.lat.disp(x, y, z, this._t ||= [0, 0, 0]); return Math.hypot(d[0], d[1], d[2]); }
  wear(c, hit) {
    const m = c.dmg, s = c.spec, cfg = this.cfg, f = cfg.fragile, hl = s.L / 2, hw = s.W / 2, g = (...a) => this.mag(m, ...a) * f; if (!m) return; const fr = Math.max(g(0, 0.5, -hl), g(-hw * 0.8, 0.5, -hl), g(hw * 0.8, 0.5, -hl)), re = Math.max(g(0, 0.5, hl), g(-hw * 0.8, 0.5, hl), g(hw * 0.8, 0.5, hl)), dl = g(-hw, 0.6, s.ws + 0.7), dr = g(hw, 0.6, s.ws + 0.7);
    if (cfg.parts) { const pop = (i, v, open) => { if (v > open) m.loose[i] = Math.max(m.loose[i], Math.min(1, v * 1.7)); }; pop(0, fr, 0.13); pop(1, re, 0.14); pop(2, dl, 0.16); pop(3, dr, 0.16); if (fr > 0.17) this.tear(c, PART.front); if (re > 0.19) this.tear(c, PART.rear); if (fr > 0.62) this.tear(c, PART.hood); if (re > 0.6) this.tear(c, PART.trunk); if (dl > 0.42) this.tear(c, PART.doorL); if (dr > 0.42) this.tear(c, PART.doorR); if (g(-hw, s.belt, s.ws + 0.3) > 0.07) this.tear(c, PART.mirrorL); if (g(hw, s.belt, s.ws + 0.3) > 0.07) this.tear(c, PART.mirrorR); }
    if (cfg.glass) [[0, s.H * 0.8, s.ws + 0.3], [0, s.H * 0.8, s.rw - 0.2], [-hw * 0.8, s.H * 0.8, s.ws + 0.9], [hw * 0.8, s.H * 0.8, s.ws + 0.9]].forEach((p, i) => { const k = g(...p) * 7 + Math.max(0, hit * f - 7) * 0.07; if (k > 0.3) this.crack(c, i, k > 0.95 ? 1 : 0.35 + k * 0.4); });
    if (cfg.wheels && c.drive) c.drive.wheels.forEach((w, i) => { if (!m.gone[i] && g(w.x, s.r, w.z) > 0.36) this.loseWheel(c, i); });
    if (cfg.engine) { m.hp = Math.min(m.hp, clamp(1.2 - fr / f * 1.2, 0, 1)); m.smoke = clamp((fr / f - 0.16) * 2.2, 0, 1); }
  }
  crack(c, i, k) { const m = this.of(c); if (m.glass[i] >= 1 || k <= m.glass[i] + 0.04) return; m.glass[i] = k; const s = c.spec, p = rot(c.quat, [0, 0, -1, 1][i] * s.W * 0.4, s.H * 0.8, [s.ws + 0.3, s.rw - 0.2, s.ws + 0.9, s.ws + 0.9][i]); this.fx.glass({ x: c.pos.x + p.x, y: c.pos.y + p.y, z: c.pos.z + p.z }, k >= 1); }
  tear(c, id) { const m = this.of(c); if (m.mask & (1 << id)) return; m.mask |= 1 << id; this.fx.debris(c, id, m); }
  loseWheel(c, i) { const m = this.of(c); if (m.gone[i]) return; m.gone[i] = 1; if (c.drive) c.drive.wheels[i].gone = true; this.fx.debris(c, 'wheel', m, i); }
  popTyre(c, i) { const m = this.of(c); if (m.flat[i]) return; m.flat[i] = 1; if (c.drive) c.drive.wheels[i].flat = true; this.fx.pop(c, i); }
  hurt(c, a) { const m = this.of(c); m.hp = Math.max(0, m.hp - a); m.smoke = Math.max(m.smoke, clamp(1 - m.hp * 1.4, 0, 1)); if (m.hp <= 0 && this.cfg.fire && !m.dead) m.fire = Math.max(m.fire, 0.01); }

  update(dt) {
    this.acc = Math.min(this.acc + dt, 0.05); let steps = 0; while (this.acc >= 1 / 60) { this.acc -= 1 / 60; steps++; }
    for (const c of this.rows) { if (!c) continue; const m = c.dmg, s = c.spec; if (m.quiet > 0) m.quiet -= dt; let moved = false; for (let k = 0; k < steps; k++) moved = m.lat.step(1 / 60, this.cfg) || moved; if (moved) { this.write(m.slot, m.lat); this.wear(c, 0); if (c.drive) c.drive.wheels.forEach((w) => { const d = m.lat.disp(w.x, s.r, w.z, [0, 0, 0]); w.ox = clamp(d[0], -0.3, 0.3); w.oz = clamp(d[2], -0.3, 0.3); w.toe = clamp(d[2] * Math.sign(w.x) * 0.5 - d[0] * 0.35, -0.3, 0.3) * (w.front ? 1 : 0.4); }); }
      const sp = Math.abs(c.speed || 0); for (let i = 0; i < 4; i++) { const g = m.loose[i]; if (!g) continue; const wind = i === 0 ? clamp((c.drive?.speed || 0) / 24, 0, 1.4) : i > 1 ? -clamp(sp / 40, 0, 0.5) : 0, goal = (i < 2 ? 0.16 + g * 0.55 : 0.25 + g * 0.6) + wind; m.hv[i] = (m.hv[i] + ((goal - m.hinge[i]) * 42 + (sp > 4 ? (Math.random() - 0.5) * sp * 2.2 : 0)) * dt) * Math.exp(-dt * 3.2); m.hinge[i] = clamp(m.hinge[i] + m.hv[i] * dt, 0.02, i < 2 ? 1.5 : 1.25); if (i === 0 && wind > 1.15 && m.hinge[0] > 1.3) this.tear(c, PART.hood); }
      if (c.drive) c.drive.power = this.cfg.engine ? (m.hp > 0.05 ? 0.25 + 0.75 * Math.min(1, m.hp * 1.25) : 0) : 1; if (m.smoke > 0.05) this.fx.smoke(c, m, dt); if (m.fire && !m.dead) { m.fire += dt; if (m.fire > 7) this.fx.explode(c); }
    }
    if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
}

/** Loose pieces: doors, bumpers, wheels. */
export class Debris {
  constructor(phys, scene, mats) { this.p = phys; this.scene = scene; this.mats = mats; this.list = []; this.cache = {}; }
  add(geo, size, pos, quat, vel, spin, look, scale = null) {
    const { R, world } = this.p; if (this.list.length > 44) this.drop(this.list[0]); const g = geo.clone(), at = (v) => new THREE.InstancedBufferAttribute(new Float32Array(v), v.length); g.setAttribute('aTint', at([look.tint.r, look.tint.g, look.tint.b])); g.setAttribute('aState', at([0, 0, 0, 0])); g.setAttribute('aDmg', at([-1, 0, 0, 0])); g.setAttribute('aDoor', at([0, 0, look.burn || 0, 0]));
    const mesh = new THREE.InstancedMesh(g, this.mats.car, 1); mesh.customDepthMaterial = this.mats.depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.scene.add(mesh); const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(quat).setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setAngularDamping(0.5).setLinearDamping(0.1)); const h = size.clone().multiplyScalar(0.46).clampScalar(0.04, 2); world.createCollider((scale ? R.ColliderDesc.ball(scale.y * 0.98) : R.ColliderDesc.cuboid(h.x, h.y, h.z)).setMass(scale ? 18 : 12).setFriction(0.6).setRestitution(scale ? 0.5 : 0.2).setCollisionGroups(0x0004fffb), body); const e = { mesh, body, life: 40, scale: scale || new THREE.Vector3(1, 1, 1) }; this.list.push(e); return e;
  }
  part(c, id, m, vel) { const f = c.spec, key = c.type + id, p = (this.cache[key] ||= partGeometry(this.mats.body(c.type), id)); if (!p) return; const g = p.geo.clone(), a = g.attributes.position, t = [0, 0, 0]; for (let k = 0; k < a.count; k++) { m.lat.disp(a.getX(k) + p.center.x, a.getY(k) + p.center.y, a.getZ(k) + p.center.z, t); a.setXYZ(k, a.getX(k) + t[0], a.getY(k) + t[1], a.getZ(k) + t[2]); } g.computeVertexNormals(); const w = p.center.clone().applyQuaternion(c.quat).add(c.pos), out = new THREE.Vector3(p.center.x / f.W, 0.35, p.center.z / f.L).applyQuaternion(c.quat).multiplyScalar(3.4); w.y += 0.1; this.add(g, p.size, w, c.quat, { x: vel.x * 0.85 + out.x, y: vel.y * 0.3 + out.y + 1.2, z: vel.z * 0.85 + out.z }, { x: (Math.random() - 0.5) * 7, y: (Math.random() - 0.5) * 5, z: (Math.random() - 0.5) * 7 }, { tint: c.tint, burn: m.burn }); g.dispose(); }
  drop(e) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.dispose(); this.p.world.removeRigidBody(e.body); this.list.splice(this.list.indexOf(e), 1); }
  clear() { while (this.list.length) this.drop(this.list[0]); }
  update(dt) { const M = (this.M ||= new THREE.Matrix4()), P = (this.P ||= new THREE.Vector3()), Q = (this.Q ||= new THREE.Quaternion()); for (const e of [...this.list]) { e.life -= dt; const t = e.body.translation(); if (e.life < 0 || t.y < -5) { this.drop(e); continue; } const r = e.body.rotation(); e.mesh.setMatrixAt(0, M.compose(P.set(t.x, t.y, t.z), Q.set(r.x, r.y, r.z, r.w), e.scale)); e.mesh.instanceMatrix.needsUpdate = true; } }
}
export { rot, unrot };
