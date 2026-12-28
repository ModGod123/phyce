import * as THREE from 'three';
import { CARS, CAR_IDS, PAINT } from './carspecs.js';
import { carGeometry, wheelGeometry } from './carmesh.js';
import { roadLines, hasRoad, signal, HALF } from '../world/city.js';
import { rng } from '../core/geo.js';
import { U } from '../core/materials.js';

const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const NEAR = 85;
let nextId = 1;

/** Every car in the city: parked, in traffic, or driven. Drawn with instancing, detailed up close and simple far away. */
export class Fleet {
  constructor({ carMat, glassMat, depth }, parked, { traffic = 46 } = {}) {
    this.group = new THREE.Group(); this.want = traffic; this.cars = []; this.pools = {}; this.carMat = carMat; this.depth = depth; this.bodyGeo = {}; const R = (this.R = rng(99)); this.t = 0; this.damage = null;
    const inst = (geo, mat, n, cast) => {
      const g = geo.clone(), tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), st = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); const at4 = (v = 0) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); if (v) for (let k = 0; k < n; k++) a.setX(k, v); return a; }, dm = at4(-1), dr = at4(), gb = at4(); g.setAttribute('aDmg', dm); if (!g.attributes.aPart) g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); g.setAttribute('aDoor', dr); if (mat === carMat) { g.setAttribute('aTint', tint); g.setAttribute('aState', st); } else { g.setAttribute('aGlass', gb); g.deleteAttribute('uv'); g.deleteAttribute('aCol'); }
      const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; m.customDepthMaterial = depth; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.tint = mat === carMat ? tint : null; m.st = st; m.dm = dm; m.dr = dr; m.gb = mat === carMat ? null : gb; this.group.add(m); return m;
    };
    for (const id of CAR_IDS) { const hi = carGeometry(CARS[id], 0); this.bodyGeo[id] = hi.body; const lo = carGeometry(CARS[id], 1); this.pools[id] = { hi: inst(hi.body, carMat, 60, true), hiG: inst(hi.glass, glassMat, 60, false), lo: inst(lo.body, carMat, 220, true) }; }
    this.wheels = [0, 1, 2].map((k) => inst(wheelGeometry(k), carMat, 340, true));
    for (const p of parked) this.add(R.pick(CAR_IDS), p.x, p.y, p.z, p.ry + (R() - 0.5) * 0.04, 'parked');
    for (let k = 0; k < traffic; k++) { const c = this.add(R.pick(['sedan', 'sedan', 'hatch', 'suv', 'pickup', 'van', 'coupe', 'muscle']), 0, 0, 0, 0, 'traffic'); this.spawnTraffic(c, null); }
  }
  add(type, x, y, z, ry, mode) {
    const c = { id: nextId++, type, spec: CARS[type], mode, pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromAxisAngle(UP, ry), tint: new THREE.Color(this.R.pick(PAINT)), light: 0, brake: 0, rev: 0, seed: this.R(), wheel: [0, 0, 0, 0], wy: null, steer: 0, speed: 0, body: null };
    this.cars.push(c); return c;
  }
  remove(c) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); this.damage?.repair(c); }

  // ── Traffic
  road(axis, line, a) { return hasRoad(axis, line, a); }
  spawnTraffic(c, focus) { // choose a random street segment, away from the player once the game is running
    const R = this.R; for (let tries = 0; tries < 60; tries++) {
      const axis = R() < 0.5 ? 'x' : 'z', line = R.pick(roadLines), a = R.pick(roadLines.slice(0, 9)), dir = R() < 0.5 ? 1 : -1; if (!hasRoad(axis, line, a)) continue; if (Math.abs(line) === HALF && dir === (axis === 'z' ? Math.sign(line) : -Math.sign(line)) * -1 && R() < 0) continue;
      const s = R.range(16, 70), x = axis === 'x' ? a + s : line, z = axis === 'z' ? a + s : line; if (focus) { const d = Math.hypot(x - focus.x, z - focus.z); if (d < 130 || d > 280) continue; }
      if (this.cars.some((o) => o !== c && o.mode === 'traffic' && Math.hypot(o.pos.x - x, o.pos.z - z) < 13)) continue;
      const lane = R() < 0.6 ? 5.25 : 1.75; this.setLeg(c, axis, line, dir > 0 ? a : a + 100, dir, lane, dir > 0 ? s : 100 - s); c.speed = 9; c.cruise = R.range(10, 14.5); c.stuck = 0; this.place(c); return true;
    } return false;
  }
  // A leg runs from one junction to the next. Right-hand traffic.
  setLeg(c, axis, line, from, dir, lane, s) { c.leg = { kind: 'line', axis, line, from, dir, lane, s, len: 100 - 15.2 }; c.turn = null; }
  legPoint(l, s, out) { // heading +x: right is +z.  heading +z: right is -x
    if (l.axis === 'x') return out.set(l.from + l.dir * s, 0, l.line + l.dir * l.lane); return out.set(l.line - l.dir * l.lane, 0, l.from + l.dir * s);
  }
  heading(l) { return l.axis === 'x' ? (l.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : l.dir > 0 ? Math.PI : 0; }
  place(c) {
    const l = c.leg; if (l.kind === 'line') { this.legPoint(l, l.s, c.pos); c.yaw = this.heading(l); } else { const t = Math.min(1, l.s / l.len), u = 1 - t, [p, q, r] = l.p; c.pos.set(u * u * p.x + 2 * u * t * q.x + t * t * r.x, 0, u * u * p.z + 2 * u * t * q.z + t * t * r.z); const dx = 2 * u * (q.x - p.x) + 2 * t * (r.x - q.x), dz = 2 * u * (q.z - p.z) + 2 * t * (r.z - q.z); c.yaw = Math.atan2(-dx, -dz); }
    c.quat.setFromAxisAngle(UP, c.yaw);
  }
  pickTurn(c) {
    const l = c.leg, node = l.from + l.dir * 100, opts = []; // the junction ahead
    const add = (axis, line, from, dir, w, kind) => { const seg = dir > 0 ? from : from - 100; if (seg < -HALF || seg >= HALF || !hasRoad(axis, line, seg)) return; opts.push({ axis, line, from, dir, w, kind }); };
    add(l.axis, l.line, node, l.dir, 5, 'straight'); const o = l.axis === 'x' ? 'z' : 'x', rightDir = l.axis === 'x' ? l.dir : -l.dir; add(o, node, l.line, rightDir, l.lane > 3 ? 3 : 0.01, 'right'); add(o, node, l.line, -rightDir, l.lane < 3 ? 3 : 0.01, 'left');
    let tot = opts.reduce((a, q) => a + q.w, 0), r = this.R() * tot; for (const q of opts) { r -= q.w; if (r <= 0) return q; } return opts[0];
  }
  updateTraffic(dt, focus, hazards) {
    this.t += dt; if ((this.refill = (this.refill || 0) - dt) < 0) { this.refill = 1; // replace cars that were knocked out of traffic, and clear old wrecks once they're far behind
      for (const c of [...this.cars]) if (c.stray && c.mode === 'parked' && Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) > 260) this.remove(c); if (this.cars.filter((c) => c.mode === 'traffic').length < this.want) { const c = this.add(this.R.pick(CAR_IDS), 0, 0, 0, 0, 'traffic'); if (!this.spawnTraffic(c, focus)) this.remove(c); } }
    const traffic = this.cars.filter((c) => c.mode === 'traffic'), movers = traffic.concat(this.cars.filter((c) => c.mode === 'driven' || c.mode === 'loose'));
    for (const c of traffic) {
      const l = c.leg; if (Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) > 300) { if (this.spawnTraffic(c, focus)) continue; }
      let want = c.cruise, gap = 1e9; const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
      for (const o of movers) { if (o === c) continue; const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z; if (dx * dx + dz * dz > 900) continue; const ah = dx * fx + dz * fz, sd = Math.abs(-dx * fz + dz * fx); if (ah > 0 && sd < 1.7 + (l.kind === 'curve' ? 0.4 : 0)) { if (l.kind === 'curve' && o.mode === 'traffic' && -Math.sin(o.yaw) * fx - Math.cos(o.yaw) * fz < -0.4) continue; gap = Math.min(gap, ah - (c.spec.L + o.spec.L) / 2); } }
      if (c.stuck > 7) gap = 1e9; // breaks a deadlock between two waiting cars
      let blockedBy = null; for (const h of hazards) { const dx = h.x - c.pos.x, dz = h.z - c.pos.z, ah = dx * fx + dz * fz, sd = Math.abs(-dx * fz + dz * fx); if (ah > 0 && ah < 26 && sd < 1.8 && Math.abs(h.y || 0) < 2) { const g = ah - c.spec.L / 2 - 0.8; if (g < gap) { gap = g; blockedBy = h; } } }
      if (gap < 40) want = Math.min(want, Math.max(0, (gap - 2.2) * 0.62));
      if (l.kind === 'line') {
        const left = l.len - l.s, node = l.from + l.dir * 100, lit = Math.abs(l.line) < HALF && Math.abs(node) < HALF; if (!c.turn) c.turn = this.pickTurn(c);
        if (c.turn.kind !== 'straight') want = Math.min(want, 5 + Math.max(0, left) * 0.35); if (!lit) want = Math.min(want, 6.5 + Math.max(0, left) * 0.4);
        const sig = lit ? signal(l.axis, this.t) : 0; if (sig === 2 || (sig === 1 && left > c.speed * 1.1)) want = Math.min(want, left < 0.6 ? 0 : Math.sqrt(2 * 3.2 * Math.max(0, left - 0.4)));
      } else want = Math.min(want, l.turn === 'straight' ? c.cruise : 6);
      const acc = want > c.speed ? 2.6 : -8; const before = c.speed; c.speed = want > c.speed ? Math.min(want, c.speed + acc * dt) : Math.max(want, c.speed + acc * dt); c.brake = want < before - 0.3 || c.speed < 0.2 ? 1 : 0;
      if (c.speed < 0.3 && gap < 5) c.stuck += dt; else if (c.speed > 2) c.stuck = 0; c.honk = blockedBy?.player && c.speed < 1 && (c.wait = (c.wait || 0) + dt) > 2.2; if (c.honk) c.wait = -this.R() * 4; if (!blockedBy) c.wait = 0;
      l.s += c.speed * dt;
      if (l.s >= l.len) { const over = l.s - l.len; if (l.kind === 'line') { const t = c.turn, lane = t.kind === 'straight' ? l.lane : t.kind === 'right' ? 5.25 : 1.75, next = { kind: 'line', axis: t.axis, line: t.line, from: t.from, dir: t.dir, lane, s: 15.2, len: 100 - 15.2 }, a = this.legPoint(l, l.len, new THREE.Vector3()), b = this.legPoint(next, 15.2, new THREE.Vector3()), m = t.kind === 'straight' ? a.clone().lerp(b, 0.5) : l.axis === 'x' ? new THREE.Vector3(b.x, 0, a.z) : new THREE.Vector3(a.x, 0, b.z); c.leg = { kind: 'curve', p: [a, m, b], s: over, len: t.kind === 'straight' ? a.distanceTo(b) : (a.distanceTo(m) + m.distanceTo(b)) * 0.82, next, turn: t.kind }; c.turn = null; } else { c.leg = l.next; c.leg.s = 15.2 + over; } }
      const yaw0 = c.yaw; this.place(c); let dy = c.yaw - yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.steer += ((dt > 0 ? THREE.MathUtils.clamp(dy / Math.max(0.3, c.speed * dt) * c.spec.wb, -0.6, 0.6) : 0) - c.steer) * 0.2; for (let k = 0; k < 4; k++) c.wheel[k] += (c.speed / c.spec.r) * dt; c.light = U.uNight.value > 0.25 || U.uRain.value > 0.3 ? 1 : 0;
    }
  }
  nearest(p, r, pick = () => true) { let best = null, bd = r; for (const c of this.cars) { if (!pick(c)) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z) + Math.abs(c.pos.y - p.y) * 1.5; if (d < bd) { bd = d; best = c; } } return best; }

  // ── Drawing
  draw(cam, showAll, dist = 520, hideGlass = null) {
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const fr = (this.fr ||= new THREE.Frustum()).setFromProjectionMatrix(M), sp = (this.sp ||= new THREE.Sphere()), cp = cam.position; for (const p of Object.values(this.pools)) p.hi.n = p.lo.n = p.hiG.n = 0; for (const w of this.wheels) w.n = 0;
    const put = (mesh, c) => { const i = mesh.n++, m0 = c.dmg; mesh.setMatrixAt(i, M2.compose(c.pos, c.quat, ONE)); if (mesh.tint) { mesh.tint.setXYZ(i, c.tint.r, c.tint.g, c.tint.b); mesh.st.setXYZW(i, c.light * (m0 ? 1 - Math.min(1, m0.lat.total * 9) : 1), c.brake, c.rev, c.seed); } if (m0) { mesh.dm.setXYZW(i, m0.slot, m0.mask, m0.hinge[0], m0.hinge[1]); mesh.dr.setXYZW(i, m0.hinge[2], m0.hinge[3], m0.burn, 0); } else { mesh.dm.setX(i, -1); mesh.dr.setZ(i, 0); } if (mesh.gb) m0 ? mesh.gb.setXYZW(i, ...m0.glass) : mesh.gb.setXYZW(i, 0, 0, 0, 0); };
    for (const c of this.cars) {
      const d = cp.distanceTo(c.pos); if (d > dist) continue; if (!showAll && d > 40) { sp.set(c.pos, 14); if (!fr.intersectsSphere(sp)) continue; } const p = this.pools[c.type];
      if (d < NEAR && p.hi.n < 60) { put(p.hi, c); if (c !== hideGlass) put(p.hiG, c);
        const s = c.spec, x = s.W / 2 - 0.13, m0 = c.dmg, wm = this.wheels[s.rim]; for (let k = 0; k < 4 && wm.n < 340; k++) { if (m0?.gone[k]) continue; const wx = k % 2 ? x : -x, wz = (k < 2 ? -1 : 1) * s.wb / 2, y = c.wy ? c.wy[k] : s.r - (m0?.flat[k] ? 0.05 : 0); V.set(wx, y, wz); let toe = 0; if (m0) { const d = m0.lat.disp(wx, s.r, wz, this._dd ||= [0, 0, 0]); V.x += d[0]; V.z += d[2]; toe = (d[2] * Math.sign(wx) * 0.5 - d[0] * 0.35) * (k < 2 ? 1 : 0.4); } V.applyQuaternion(c.quat).add(c.pos); Q.setFromAxisAngle(UP, (k < 2 ? c.steer : 0) + toe).premultiply(c.quat); const roll = (this._r ||= new THREE.Quaternion()).setFromAxisAngle(V2.set(1, 0, 0), -c.wheel[k]); Q.multiply(roll); const i = wm.n++; wm.setMatrixAt(i, M2.compose(V, Q, V2.set(0.38, s.r * (m0?.flat[k] ? 0.93 : 1), s.r))); wm.dr.setZ(i, m0?.burn || 0); }
      } else if (p.lo.n < 220) put(p.lo, c);
    }
    const flush = (m, n) => { m.count = n; if (!n) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.dm.needsUpdate = m.dr.needsUpdate = true; if (m.tint) { m.tint.needsUpdate = true; m.st.needsUpdate = true; } if (m.gb) m.gb.needsUpdate = true; };
    for (const p of Object.values(this.pools)) { flush(p.hi, p.hi.n); flush(p.lo, p.lo.n); flush(p.hiG, p.hiG.n); } for (const w of this.wheels) flush(w, w.n);
  }
}
