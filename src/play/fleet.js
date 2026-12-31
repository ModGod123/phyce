import * as THREE from 'three';
import { CARS, CAR_IDS, KERBSIDE, PAINT, trafficPick, paintOf } from './carspecs.js';
import { carGeometry, wheelGeometry } from './carmesh.js';
import { roadLines, hasRoad, signal, HALF } from '../world/city.js';
import { rng } from '../core/geo.js';
import { U } from '../core/materials.js';

const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const NEAR = 62, MID = 130, CABIN = 20, BESIDE = 9;
/** The same corners under a second name, so many meshes can draw one body without holding it twice. */
const share = (geo, index = geo.index) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(index); g.boundingSphere = geo.boundingSphere; return g; };
/** A body without the knobs, stitches and switches nobody can make out from across the street. */
export const plain = (geo) => { const I = geo.index.array, P = geo.attributes.position.array, M = geo.attributes.aMat.array, out = []; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, l = M[I[k] * 4]; if (l > 11.5 && l < 19.5) { const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; if (Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) < 1.1e-3) continue; } out.push(I[k], I[k + 1], I[k + 2]); } return share(geo, new THREE.BufferAttribute(new Uint32Array(out), 1)); };
let nextId = 1;

/** Every car in the city: parked, in traffic, or driven. Drawn with instancing, detailed up close and simple far away. */
export class Fleet {
  constructor({ carMat, glassMat, depth }, parked, { traffic = 46 } = {}) {
    this.group = new THREE.Group(); this.want = traffic; this.cars = []; this.pools = {}; this.carMat = carMat; this.depth = depth; this.bodyGeo = {}; const R = (this.R = rng(99)); this.t = 0; this.damage = null;
    const inst = (geo, mat, n, cast) => {
      const g = share(geo), tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), st = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); const at4 = (v = 0) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); if (v) for (let k = 0; k < n; k++) a.setX(k, v); return a; }, dm = at4(-1), dr = at4(), gb = at4(); g.setAttribute('aDmg', dm); if (!g.attributes.aPart) g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); g.setAttribute('aDoor', dr); if (mat === carMat) { g.setAttribute('aTint', tint); g.setAttribute('aState', st); } else { g.setAttribute('aGlass', gb); g.deleteAttribute('uv'); g.deleteAttribute('aCol'); }
      const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; m.customDepthMaterial = depth; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.tint = mat === carMat ? tint : null; m.st = st; m.dm = dm; m.dr = dr; m.gb = mat === carMat ? null : gb; this.group.add(m); return m;
    };
    for (const id of CAR_IDS) { const hi = carGeometry(CARS[id], 0); this.bodyGeo[id] = hi.body; const lo = carGeometry(CARS[id], 1); this.pools[id] = { hi: inst(hi.body, carMat, 40, true), mid: inst(plain(hi.body), carMat, 60, true), hiG: inst(hi.glass, glassMat, 60, false), lo: inst(lo.body, carMat, 70, true), far: inst(carGeometry(CARS[id], 2).body, carMat, 150, false) }; }
    this.inst = inst; this.glassMat = glassMat; this.pending = new Set(); this.close = {}; this.closeWheel = [];
    this.wheels = [0, 1, 2, 3, 4, 5, 6].map((k) => { const w = inst(wheelGeometry(k), carMat, 90, true); w.lo = inst(wheelGeometry(k, 1), carMat, 260, true); return w; });
    for (const p of parked) this.add(R.pick(KERBSIDE), p.x, p.y, p.z, p.ry + (R() - 0.5) * 0.04, 'parked');
    for (let k = 0; k < traffic; k++) { const c = this.add(trafficPick(R), 0, 0, 0, 0, 'traffic'); this.spawnTraffic(c, null); }
  }
  /** The model for a car you are standing next to. It is built off to the side the first time it is wanted, and only a few are kept. */
  fine(key) {
    if (this.pending.has(key) || this.noSmith) return; if (!this.smith) { this.smith = new Worker(new URL('./carworker.js', import.meta.url), { type: 'module' }); this.smith.onerror = (e) => { console.warn('Fine car models are off', e.message); this.noSmith = true; this.pending.clear(); };
      const geo = ({ a, i }) => { const g = new THREE.BufferGeometry(); for (const n in a) g.setAttribute(n, new THREE.BufferAttribute(a[n][0], a[n][1])); g.setIndex(new THREE.BufferAttribute(i, 1)); g.computeBoundingSphere(); return g; };
      this.smith.onmessage = ({ data: { key, body, glass } }) => { this.pending.delete(key); if (typeof key === 'number') { this.closeWheel[key] = this.inst(geo(body), this.carMat, 12, true); return; } this.close[key] = { body: this.inst(geo(body), this.carMat, 2, true), glass: this.inst(geo(glass), this.glassMat, 2, false), used: this.drawn };
        const old = Object.keys(this.close).sort((a, b) => this.close[a].used - this.close[b].used); while (old.length > 6) { const k = old.shift(); for (const m of [this.close[k].body, this.close[k].glass]) { this.group.remove(m); m.geometry.dispose(); m.dispose(); } delete this.close[k]; } }; }
    this.pending.add(key); this.smith.postMessage(key);
  }
  add(type, x, y, z, ry, mode) {
    const c = { id: nextId++, yaw: ry, type, spec: CARS[type], mode, pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromAxisAngle(UP, ry), tint: new THREE.Color(this.R.pick(PAINT)), light: 0, brake: 0, rev: 0, seed: this.R(), wheel: [0, 0, 0, 0], wy: null, steer: 0, speed: 0, body: null };
    c.tint.set(paintOf(type, '#' + c.tint.getHexString())); this.cars.push(c); return c;
  }
  remove(c) { if (c.ai) this.retire?.(c); c.crew = null; const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); this.damage?.repair(c); }

  // ── Traffic
  road(axis, line, a) { return hasRoad(axis, line, a); }
  spawnTraffic(c, focus) { // choose a random street segment, away from the player once the game is running
    const R = this.R; for (let tries = 0; tries < 60; tries++) {
      const axis = R() < 0.5 ? 'x' : 'z', by = (v) => (focus ? Math.max(0, Math.min(roadLines.length - 1, Math.round((v + HALF) / 100) + R.int(-3, 3))) : R.int(0, roadLines.length - 1)), line = roadLines[by(focus && focus[axis === 'x' ? 'z' : 'x'])], a = roadLines[by(focus && focus[axis])], dir = R() < 0.5 ? 1 : -1; if (!hasRoad(axis, line, a)) continue; if (Math.abs(line) === HALF && dir === (axis === 'z' ? Math.sign(line) : -Math.sign(line)) * -1 && R() < 0) continue;
      const s = R.range(16, 70), x = axis === 'x' ? a + s : line, z = axis === 'z' ? a + s : line; if (focus) { const d = Math.hypot(x - focus.x, z - focus.z); if (d < 130 || d > 280) continue; }
      if (this.cars.some((o) => o !== c && o.mode === 'traffic' && Math.hypot(o.pos.x - x, o.pos.z - z) < 13)) continue;
      const lane = R() < 0.6 ? 5.25 : 1.75; this.setLeg(c, axis, line, dir > 0 ? a : a + 100, dir, lane, dir > 0 ? s : 100 - s); c.speed = 9; c.cruise = R.range(10, 14.5); c.stuck = 0; c.crew = this.people ? (c.spec.police && this.officers ? this.officers(c) : this.people.crew(c)) : null; c.siren = false; c.drift = 0; c.dying = 0; c.wreck = false; this.place(c); return true;
    } return false;
  }
  // A leg runs from one junction to the next. Right-hand traffic.
  setLeg(c, axis, line, from, dir, lane, s) { c.leg = { kind: 'line', axis, line, from, dir, lane, s, len: 100 - 15.2 }; c.turn = null; }
  legPoint(l, s, out) { // heading +x: right is +z.  heading +z: right is -x
    if (l.axis === 'x') return out.set(l.from + l.dir * s, 0, l.line + l.dir * l.lane); return out.set(l.line - l.dir * l.lane, 0, l.from + l.dir * s);
  }
  heading(l) { return l.axis === 'x' ? (l.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : l.dir > 0 ? Math.PI : 0; }
  place(c) {
    const l = c.leg; if (l.kind === 'line') { this.legPoint(l, l.s, c.pos); c.yaw = this.heading(l); if (l.goal !== undefined) c.yaw -= Math.atan2(Math.sign(l.goal - l.lane) * 1.7, Math.max(4, c.speed)) * Math.min(1, Math.abs(l.goal - l.lane) * 1.5); } else { const t = Math.min(1, l.s / l.len), u = 1 - t, [p, q, r] = l.p; c.pos.set(u * u * p.x + 2 * u * t * q.x + t * t * r.x, 0, u * u * p.z + 2 * u * t * q.z + t * t * r.z); const dx = 2 * u * (q.x - p.x) + 2 * t * (r.x - q.x), dz = 2 * u * (q.z - p.z) + 2 * t * (r.z - q.z); c.yaw = Math.atan2(-dx, -dz); }
    if (c.drift) { c.pos.x += Math.cos(c.yaw) * c.drift; c.pos.z -= Math.sin(c.yaw) * c.drift; } c.quat.setFromAxisAngle(UP, c.yaw);
  }
  pickTurn(c) {
    const l = c.leg, node = l.from + l.dir * 100, opts = []; // the junction ahead
    const add = (axis, line, from, dir, w, kind) => { const seg = dir > 0 ? from : from - 100; if (!hasRoad(axis, line, seg)) return; opts.push({ axis, line, from, dir, w, kind }); };
    add(l.axis, l.line, node, l.dir, 5, 'straight'); const o = l.axis === 'x' ? 'z' : 'x', rightDir = l.axis === 'x' ? l.dir : -l.dir; add(o, node, l.line, rightDir, l.lane > 3 ? 3 : 0.01, 'right'); add(o, node, l.line, -rightDir, l.lane < 3 ? 3 : 0.01, 'left');
    let tot = opts.reduce((a, q) => a + q.w, 0), r = this.R() * tot; for (const q of opts) { r -= q.w; if (r <= 0) return q; } return opts[0];
  }
  updateTraffic(dt, focus, hazards) {
    this.t += dt; if ((this.refill = (this.refill || 0) - dt) < 0) { this.refill = 1; // replace cars that were knocked out of traffic, and clear old wrecks once they're far behind
      for (const c of [...this.cars]) if (c.stray && c.mode === 'parked' && !c.block && Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) > 260) this.remove(c); if (this.cars.filter((c) => c.mode === 'traffic').length < this.want) { const c = this.add(this.patrols && !this.cars.some((o) => o.spec.police && o.mode === 'traffic') ? 'police' : trafficPick(this.R), 0, 0, 0, 0, 'traffic'); if (!this.spawnTraffic(c, focus)) this.remove(c); } }
    const traffic = this.cars.filter((c) => c.mode === 'traffic'), movers = traffic.concat(this.cars.filter((c) => c.mode === 'driven' || c.mode === 'cop' || c.mode === 'loose' || c.wreck || c.block));
    for (const c of traffic) {
      const l = c.leg; if (Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) > 300) { if (this.spawnTraffic(c, focus)) continue; }
      if (!c.crew) c.crew = this.people?.crew(c) || []; const dead = c.crew[0]?.hp <= 0; if (dead) { c.dying = (c.dying || 0) + dt; c.drift += (c.seed > 0.5 ? 0.55 : -0.55) * dt * Math.min(1, c.speed / 4); c.speed = Math.max(0, c.speed - dt * (2.4 + c.seed * 1.6)); c.brake = 0; c.honk = c.dying < 7 && Math.floor(c.dying / 0.45) !== Math.floor((c.dying - dt) / 0.45); if (c.speed <= 0 && l.kind !== 'gone') { c.mode = 'parked'; c.stray = c.wreck = true; this.stopped?.(c); continue; } }
      let want = dead ? c.speed : c.cruise * (this.rush ? 1.9 : 1), gap = 1e9, block = null; const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
      for (const o of movers) { if (o === c) continue; const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z; if (dx * dx + dz * dz > 900) continue; const ah = dx * fx + dz * fz, sd = Math.abs(-dx * fz + dz * fx); if (ah > 0 && sd < 1.7 + (l.kind === 'curve' ? 0.4 : 0)) { if (l.kind === 'curve' && o.mode === 'traffic' && -Math.sin(o.yaw) * fx - Math.cos(o.yaw) * fz < -0.4) continue; const q = ah - (c.spec.L + o.spec.L) / 2; if (q < gap) { gap = q; block = o; } } }
      // Pull out round a wreck or an abandoned car when the other lane is clear.
      if (block && !dead && l.kind === 'line' && l.goal === undefined && gap < 16 && (block.wreck || (block.mode !== 'traffic' && Math.abs(block.speed) < 0.5)) && l.len - l.s > 12) { const to = l.lane > 3 ? 1.75 : 5.25, side = (to - l.lane), rx = Math.cos(c.yaw) * side, rz = -Math.sin(c.yaw) * side; if (!movers.some((o) => o !== c && o !== block && Math.abs((o.pos.x - c.pos.x - rx) * fx + (o.pos.z - c.pos.z - rz) * fz - 3) < 11 && Math.abs(-(o.pos.x - c.pos.x - rx) * fz + (o.pos.z - c.pos.z - rz) * fx) < 1.6)) l.goal = to; }
      if (l.goal !== undefined) { const m = Math.sign(l.goal - l.lane) * dt * 1.7; if (Math.abs(l.goal - l.lane) <= Math.abs(m)) { l.lane = l.goal; delete l.goal; } else l.lane += m; if (gap > 0.7) gap = Math.max(gap, 5); }
      if (c.stuck > 14) gap = 1e9; // breaks a deadlock between two waiting cars
      let blockedBy = null; for (const h of hazards) { const dx = h.x - c.pos.x, dz = h.z - c.pos.z, ah = dx * fx + dz * fz, sd = Math.abs(-dx * fz + dz * fx); if (ah > 0 && ah < 26 && sd < 1.8 && Math.abs(h.y || 0) < 2) { const g = ah - c.spec.L / 2 - 0.8; if (g < gap) { gap = g; blockedBy = h; } } }
      if (gap < 40) want = Math.min(want, Math.max(0, (gap - 2.2) * 0.62));
      if (l.kind === 'line') {
        const left = l.len - l.s, node = l.from + l.dir * 100, lit = Math.abs(l.line) < HALF && Math.abs(node) < HALF; if (!c.turn) c.turn = this.pickTurn(c);
        if (c.turn.kind !== 'straight') want = Math.min(want, 5 + Math.max(0, left) * 0.35); if (!lit) want = Math.min(want, 6.5 + Math.max(0, left) * 0.4);
        const sig = lit && !this.rush && !c.scared ? signal(l.axis, this.t) : 0; if (sig === 2 || (sig === 1 && left > c.speed * 1.1)) want = Math.min(want, left < 0.6 ? 0 : Math.sqrt(2 * 3.2 * Math.max(0, left - 0.4)));
      } else want = Math.min(want, l.turn === 'straight' ? c.cruise : 6);
      if (dead) want = c.speed; const acc = want > c.speed ? 2.6 : -8; const before = c.speed; c.speed = want > c.speed ? Math.min(want, c.speed + acc * dt) : Math.max(want, c.speed + acc * dt); c.brake = want < before - 0.3 || c.speed < 0.2 ? 1 : 0;
      if (c.speed < 0.3 && gap < 5) c.stuck += dt; else if (c.speed > 2) c.stuck = 0; c.honk = blockedBy?.player && c.speed < 1 && (c.wait = (c.wait || 0) + dt) > 2.2; if (c.honk) c.wait = -this.R() * 4; if (!blockedBy) c.wait = 0;
      l.s += c.speed * dt;
      if (l.s >= l.len) { const over = l.s - l.len; if (l.kind === 'line') { const t = c.turn, lane = t.kind === 'straight' ? l.lane : t.kind === 'right' ? 5.25 : 1.75, next = { kind: 'line', axis: t.axis, line: t.line, from: t.from, dir: t.dir, lane, s: 15.2, len: 100 - 15.2 }, a = this.legPoint(l, l.len, new THREE.Vector3()), b = this.legPoint(next, 15.2, new THREE.Vector3()), m = t.kind === 'straight' ? a.clone().lerp(b, 0.5) : l.axis === 'x' ? new THREE.Vector3(b.x, 0, a.z) : new THREE.Vector3(a.x, 0, b.z); c.leg = { kind: 'curve', p: [a, m, b], s: over, len: t.kind === 'straight' ? a.distanceTo(b) : (a.distanceTo(m) + m.distanceTo(b)) * 0.82, next, turn: t.kind }; c.turn = null; } else { c.leg = l.next; c.leg.s = 15.2 + over; } }
      const yaw0 = c.yaw; this.place(c); let dy = c.yaw - yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.steer += ((dt > 0 ? THREE.MathUtils.clamp(dy / Math.max(0.3, c.speed * dt) * c.spec.wb, -0.6, 0.6) : 0) - c.steer) * 0.2; for (let k = 0; k < 4; k++) c.wheel[k] += (c.speed / c.spec.r) * dt; c.light = U.uNight.value > 0.25 || U.uRain.value > 0.3 ? 1 : 0;
    }
  }
  nearest(p, r, pick = () => true) { let best = null, bd = r; for (const c of this.cars) { if (!pick(c)) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z) + Math.abs(c.pos.y - p.y) * 1.5; if (d < bd) { bd = d; best = c; } } return best; }

  // ── Drawing
  draw(cam, showAll, dist = 520, hideGlass = null) {
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const fr = (this.fr ||= new THREE.Frustum()).setFromProjectionMatrix(M), sp = (this.sp ||= new THREE.Sphere()), cp = cam.position; for (const p of Object.values(this.pools)) p.hi.n = p.mid.n = p.lo.n = p.far.n = p.hiG.n = 0; for (const w of this.wheels) w.n = w.lo.n = 0; for (const k in this.close) this.close[k].body.n = this.close[k].glass.n = 0; for (const w of this.closeWheel) if (w) w.n = 0; const now = ++this.drawn || (this.drawn = 1), near = (this.detail || 1) < 0.8 ? 0 : BESIDE;
    const put = (mesh, c) => { const i = mesh.n++, m0 = c.dmg; mesh.setMatrixAt(i, M2.compose(c.pos, c.quat, ONE)); if (mesh.tint) { mesh.tint.setXYZ(i, c.tint.r, c.tint.g, c.tint.b); mesh.st.setXYZW(i, c.light * (m0 ? 1 - Math.min(1, m0.lat.total * 9) : 1), c.brake, c.rev, c.seed + (c.siren && !m0?.dead ? 2 : 0)); } if (m0) { mesh.dm.setXYZW(i, m0.slot, m0.mask, m0.hinge[0], m0.hinge[1]); mesh.dr.setXYZW(i, m0.hinge[2], m0.hinge[3], m0.burn, 0); } else { mesh.dm.setX(i, -1); mesh.dr.setXYZW(i, 0, 0, 0, 0); } if (mesh.gb) m0 ? mesh.gb.setXYZW(i, ...m0.glass) : mesh.gb.setXYZW(i, 0, 0, 0, 0); };
    const picks = new Set(near ? this.cars.filter((c) => cp.distanceTo(c.pos) < near + c.spec.L / 2).sort((a, b) => cp.distanceTo(a.pos) - cp.distanceTo(b.pos)).slice(0, 2) : []); // the two nearest
    for (const c of this.cars) {
      const d = cp.distanceTo(c.pos); if (d > dist) continue; if (!showAll && d > 40) { sp.set(c.pos, 14); if (!fr.intersectsSphere(sp)) continue; } const p = this.pools[c.type];
      if (d < NEAR * (this.detail || 1) && p.hiG.n < 60) { let f = null; if (d < near + c.spec.L / 2 && picks.has(c)) { f = this.close[c.type]; if (f) f.used = now; else this.fine(c.type); } if (f) { put(f.body, c); if (c !== hideGlass) put(f.glass, c); } else { put(d < CABIN * (this.detail || 1) && p.hi.n < 40 ? p.hi : p.mid, c); if (c !== hideGlass) put(p.hiG, c); }
        const s = c.spec, x = s.bike ? 0 : s.W / 2 - 0.13 + (s.track || 0), m0 = c.dmg, wh = this.wheels[c.tune?.rim >= 0 && !s.bike ? c.tune.rim : s.rim], rk = this.wheels.indexOf(wh), wf = d < near + s.L / 2 && picks.has(c) ? this.closeWheel[rk] || (this.fine(rk), null) : null, wm = wf && wf.n < 9 ? wf : d < 24 * (this.detail || 1) && wh.n < 88 ? wh : wh.lo, wide = s.tyre || 0.38; for (let k = 0; k < 4 && wm.n < (wm === wf ? 12 : wm === wh ? 90 : 260); k += s.bike ? 2 : 1) { if (m0?.gone[k]) continue; const wx = k % 2 ? x : -x, wz = (k < 2 ? -1 : 1) * s.wb / 2, y = c.wy ? c.wy[k] : s.r - (m0?.flat[k] ? 0.05 : 0); V.set(wx, y, wz); let toe = 0; if (m0) { const d = m0.lat.disp(wx, s.r, wz, this._dd ||= [0, 0, 0]); V.x += d[0]; V.z += d[2]; toe = (d[2] * Math.sign(wx) * 0.5 - d[0] * 0.35) * (k < 2 ? 1 : 0.4); } V.applyQuaternion(c.quat).add(c.pos); Q.setFromAxisAngle(UP, (k < 2 ? c.steer : 0) + toe).premultiply(c.quat); const roll = (this._r ||= new THREE.Quaternion()).setFromAxisAngle(V2.set(1, 0, 0), -c.wheel[k]); Q.multiply(roll); const i = wm.n++; wm.setMatrixAt(i, M2.compose(V, Q, V2.set(wide, s.r * (m0?.flat[k] ? 0.93 : 1), s.r))); wm.dr.setZ(i, m0?.burn || 0); }
      } else if (d < MID && p.lo.n < 70) put(p.lo, c); else if (p.far.n < 150) put(p.far, c);
    }
    const flush = (m, n) => { m.count = n; m.visible = n > 0; if (!n) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.dm.needsUpdate = m.dr.needsUpdate = true; if (m.tint) { m.tint.needsUpdate = true; m.st.needsUpdate = true; } if (m.gb) m.gb.needsUpdate = true; };
    for (const p of Object.values(this.pools)) { flush(p.hi, p.hi.n); flush(p.mid, p.mid.n); flush(p.lo, p.lo.n); flush(p.far, p.far.n); flush(p.hiG, p.hiG.n); } for (const k in this.close) { const f = this.close[k]; flush(f.body, f.body.n); flush(f.glass, f.glass.n); } for (const w of this.closeWheel) if (w) flush(w, w.n); for (const w of this.wheels) { flush(w, w.n); flush(w.lo, w.lo.n); }
  }
}
