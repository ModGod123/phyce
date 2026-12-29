import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp;
export const hackDefaults = () => ({ esp: false, boxes: true, bones: false, names: true, health: true, cars: false, lines: false, items: false, range: 150, aim: false, aimWhen: 'aim', cone: 14, smooth: 0.55, part: 'head', who: 'all', sight: true, circle: true, trigger: false, delay: 0.05, noRecoil: false, noSpread: false });
export const HACK_RANGES = { range: [30, 300], cone: [2, 90], smooth: [0.05, 1], delay: [0, 0.5] };
// Lines of the stick figure, as pairs of bones.
const BONES = [[4, 3], [3, 2], [2, 0], [2, 6], [6, 7], [7, 8], [2, 15], [15, 16], [16, 17], [0, 11], [11, 12], [12, 13], [0, 20], [20, 21], [21, 22]];
const KIND = { cop: ['Police', '#6fa8ff'], gang: ['Gang', '#ff8a3d'], mad: ['Hostile', '#ff3d4f'], wiz: ['Wizard', '#c58bff'], civ: ['Civilian', '#f2f4f7'] };

/** The cheat menu's toys: seeing through walls, aiming by itself, firing by itself. */
export class Hacks {
  constructor(g, sb) { this.g = g; this.sb = sb; this.on = hackDefaults(); this.lock = null; this.seen = 0; }
  kind(p) { return p.wizard ? 'wiz' : p.fight || p.mind?.mad ? 'mad' : p.cop || p.mind?.team === 'police' ? 'cop' : p.gang || p.mind ? 'gang' : 'civ'; }
  *targets(wizards = false) { const g = this.g; for (const p of g.people.active || []) if (!p.gone && !p.rag && p.hp > 0 && p.bp && p.M) yield p; if (wizards) for (const p of g.people.wizards) if (p.show && p.bp) yield p; for (const c of g.fleet.cars) if (c.crew && c !== g.car) for (const p of c.crew) if (p.hp > 0 && p.M && p.bp && p.pos.distanceTo(g.camera.position) < 60) yield p; }
  point(p, part) { const b = (part === 'head' ? 4 : part === 'legs' ? 12 : 2) * 3, up = part === 'head' ? 0.09 : 0.06; return V(p.pos.x + p.bp[b], p.pos.y + p.bp[b + 1] + up, p.pos.z + p.bp[b + 2]); }
  wanted(p) { const k = this.kind(p); return this.on.who === 'all' ? true : k !== 'civ'; }
  /** Best target inside the circle: nearest to the crosshair, sticking with the last one while it still qualifies. */
  find() {
    const g = this.g, C = g.camera, d0 = V(0, 0, -1).applyQuaternion(C.quaternion), H = this.on, lim = Math.cos((H.cone * Math.PI) / 180); let best = null, bs = lim; for (const p of this.targets()) { if (!this.wanted(p)) continue; const at = this.point(p, H.part), v = at.clone().sub(C.position), l = v.length(); if (l > H.range) continue; const c = v.dot(d0) / l + (p === this.lock ? 0.004 : 0); if (c > bs && (!H.sight || p.car || this.sb.combat.clearLine(C.position, at))) { bs = c; best = p; } } return best;
  }
  /** Runs before the weapon code, so it can hold the trigger. */
  update(dt, act) {
    const g = this.g, H = this.on, G = this.sb.guns, gun = G.def.cls === 'gun'; G.steady = H.noRecoil; G.exact = H.noSpread; if (!act.live || !gun || g.home.seat || this.sb.tumble.on) { this.lock = null; return; }
    if (H.aim && (H.aimWhen === 'always' || (H.aimWhen === 'aim' ? act.aim : act.fire))) { const p = (this.lock = this.find()); if (p) { const C = g.camera, v = this.point(p, H.part).sub(C.position), yaw = Math.atan2(-v.x, -v.z), pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)), e = new THREE.Euler().setFromQuaternion(C.quaternion, 'YXZ'), k = 1 - Math.pow(1 - H.smooth, dt * 30), dy = wrap(yaw - e.y) * k, dp = (pitch - e.x) * k; if (g.car) { g.look.yaw += dy; g.look.pitch = clamp(g.look.pitch + dp, -1.2, 1.2); g.look.idle = 0; } else { g.yaw += dy; g.pitch = clamp(g.pitch + dp, -1.5, 1.5); } } } else this.lock = null;
    if (H.trigger) { const { o, d } = G.ray(), h = this.sb.trace(o, d, Math.min(H.range, 300), g.car?.drive?.body), p = h?.person || h?.rider?.p; if (p && p.hp > 0 && !p.wizard && this.wanted(p)) { this.seen += dt; if (this.seen >= H.delay) act.fire = act.fireHit = true; } else this.seen = 0; }
  }
  /** Paints boxes, names and lines over the picture. x is a 2D context the size of the screen. */
  draw(x, W, Hh) {
    const g = this.g, H = this.on, C = g.camera; x.clearRect(0, 0, W, Hh); if (H.aim && H.circle && g.sb.guns.def.cls === 'gun' && H.cone < 80) { const r = (Math.tan((H.cone * Math.PI) / 180) / Math.tan((C.fov * Math.PI) / 360)) * (Hh / 2); x.strokeStyle = 'rgb(255 255 255 / .35)'; x.lineWidth = 1.5; x.beginPath(); x.arc(W / 2, Hh / 2, r, 0, 6.3); x.stroke(); } if (!H.esp) return;
    const f = V(0, 0, -1).applyQuaternion(C.quaternion), P = V(), at = (px, py, pz) => { P.set(px, py, pz); if ((px - C.position.x) * f.x + (py - C.position.y) * f.y + (pz - C.position.z) * f.z < 0.3) return null; P.project(C); return [(P.x * 0.5 + 0.5) * W, (0.5 - P.y * 0.5) * Hh]; }; x.textAlign = 'center'; x.lineJoin = 'round';
    const text = (t, a, b, col, px = 13) => { x.font = `650 ${px}px "Archivo Variable", sans-serif`; x.lineWidth = 3; x.strokeStyle = 'rgb(0 0 0 / .75)'; x.strokeText(t, a, b); x.fillStyle = col; x.fillText(t, a, b); };
    if (H.cars) for (const c of g.fleet.cars) { if (c === g.car || (c.mode === 'parked' && !c.crew?.length)) continue; const d = c.pos.distanceTo(C.position); if (d > H.range) continue; const s = c.spec, pts = []; for (const i of [-1, 1]) for (const j of [0, 1]) for (const k of [-1, 1]) { const q = V((i * s.W) / 2, j * s.H, (k * s.L) / 2).applyQuaternion(c.quat).add(c.pos); pts.push(at(q.x, q.y, q.z)); } if (pts.some((q) => !q)) continue; const X = pts.map((q) => q[0]), Y = pts.map((q) => q[1]), a = Math.min(...X), b = Math.min(...Y); x.strokeStyle = '#3de0c8'; x.lineWidth = 1.5; x.strokeRect(a, b, Math.max(...X) - a, Math.max(...Y) - b); if (H.names) text(`${s.name}  ${Math.round(d)} m`, (a + Math.max(...X)) / 2, b - 6, '#3de0c8', 12); }
    if (H.items) for (const o of g.sb.guns.drops) { const t = o.body.translation(), q = at(t.x, t.y, t.z); if (q) { x.fillStyle = '#ffc629'; x.fillRect(q[0] - 3, q[1] - 3, 6, 6); text(o.id, q[0], q[1] - 8, '#ffc629', 11); } }
    for (const p of this.targets(true)) { const d = p.pos.distanceTo(C.position); if (d > H.range) continue; const [name, col] = KIND[this.kind(p)], B = p.bp, X = p.pos.x, Y = p.pos.y, Z = p.pos.z, lo = p.sit ? B[1] - 0.4 : 0, hd = at(X + B[12], Y + B[13] + 0.24, Z + B[14]), ft = at(X + B[0], Y + lo, Z + B[2]); if (!hd || !ft) continue; const h = Math.max(6, ft[1] - hd[1]), w = h * (p.sit ? 0.8 : 0.42), cx = (hd[0] + ft[0]) / 2, live = p === this.lock ? '#ffffff' : col; if (cx < -w || cx > W + w || ft[1] < 0 || hd[1] > Hh) continue;
      if (H.lines) { x.strokeStyle = col; x.globalAlpha = 0.6; x.lineWidth = 1.2; x.beginPath(); x.moveTo(W / 2, Hh); x.lineTo(cx, ft[1]); x.stroke(); x.globalAlpha = 1; }
      if (H.boxes) { const l = Math.min(w, h) * 0.3, a = cx - w / 2, b = cx + w / 2, t = hd[1], u = ft[1]; for (const [c, lw] of [['rgb(0 0 0 / .7)', 4], [live, 2]]) { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); for (const [q, r, sx, sy] of [[a, t, 1, 1], [b, t, -1, 1], [a, u, 1, -1], [b, u, -1, -1]]) { x.moveTo(q + sx * l, r); x.lineTo(q, r); x.lineTo(q, r + sy * l); } x.stroke(); } }
      if (H.bones && d < 80) { x.strokeStyle = live; x.lineWidth = 1.6; x.beginPath(); for (const [a, b] of BONES) { const u = at(X + B[a * 3], Y + B[a * 3 + 1], Z + B[a * 3 + 2]), v = at(X + B[b * 3], Y + B[b * 3 + 1], Z + B[b * 3 + 2]); if (u && v) { x.moveTo(...u); x.lineTo(...v); } } x.stroke(); }
      if (H.health && !p.wizard) { const k = clamp(p.hp / 100, 0, 1), a = cx - w / 2 - 7; x.fillStyle = 'rgb(0 0 0 / .7)'; x.fillRect(a - 1, hd[1] - 1, 5, h + 2); x.fillStyle = k > 0.6 ? '#3dff9a' : k > 0.3 ? '#ffc629' : '#ff3d4f'; x.fillRect(a, hd[1] + h * (1 - k), 3, h * k); }
      if (H.names && (d < 60 || p === this.lock || this.kind(p) !== 'civ')) text(`${name}  ${Math.round(d)} m`, cx, hd[1] - 6, live, d < 40 ? 13 : 11); }
  }
}
