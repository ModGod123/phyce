import * as THREE from 'three';
import { ITEMS, itemGeometry } from './items.js';
import { isGun } from './gunmesh.js';
import { KERB } from '../world/city.js';
import { pace } from '../world/anim.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// The same grips the player's hands use, turned into the frame of a body's wrist.
const HANG = E(Math.PI / 2, 0, 0), GRIP = V(-0.0106, -0.0444, 0.1111), GRIPQ = E(-0.024, -0.605, 0.063).multiply(HANG), GRIPI = GRIPQ.clone().invert(), UNDER = V(-0.052, -0.052, 0.062), UNDERQ = E(-0.12, -0.72, 1.32).multiply(HANG), CUP = V(-0.0771, -0.0669, 0.034), CUPQ = E(-0.209, -0.844, 1.118).multiply(HANG);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), ONE = V(1, 1, 1);
// How each weapon is used by somebody else: distance they like, rounds per burst, pause between bursts, and how much a hit takes from the player.
const STYLE = { pistol: [11, 3, 1.0, 9], revolver: [11, 2, 1.5, 15], stun: [6, 1, 3, 12], smg: [9, 7, 1.1, 5], sawnoff: [6, 1, 1.7, 5], shotgun: [7, 1, 1.5, 5], rifle: [17, 5, 1.0, 8], battle: [16, 4, 1.2, 10], lmg: [18, 12, 1.6, 7], sniper: [40, 1, 2.6, 34], fists: [1.1], bat: [1.35], knife: [1.15], machete: [1.25] };
export const street = (v) => Math.abs((((v % 100) + 100) % 100) - 50) < 9.4;
export const groundAt = (x, z) => (street(x) || street(z) ? 0 : KERB);
const melee = (w) => ITEMS[w]?.cls === 'melee' || w === 'fists';

/** Gang members and police on foot: how they move, aim, fight and hold what they carry. Who they are angry with is decided by gangs.js and police.js. */
export class Combat {
  constructor(game, sb) { this.g = game; this.sb = sb; this.list = []; this.pools = {}; this.t = 0; game.people.actors = this.list; }
  add(kind, x, z, o = {}) {
    const g = this.g, p = o.person || g.people.make(kind); Object.assign(p, { inj: null, limp: null, clutch: null, clutchK: 0, reel: null, sway: null, dying: 0, tough: (o.hp || 100) / 100, move: 0, cur: 0, texts: false, phone: 0, panic: 0, fight: false, hp: o.hp || 100, gone: false, up: 1, fromT: 0, scared: 0, swing: 0.5, cuts: null, wounds: null, tear: null, bleed: 0, pooled: false }); p.mind = { team: o.team, weapon: o.weapon || 'fists', out: false, mad: false, aim: 0, cool: 0.6 + Math.random() * 0.8, burst: 0, mag: 0, see: 0, acc: o.acc ?? 0.5, home: o.home || null, side: Math.random() < 0.5 ? -1 : 1, t: Math.random(), lie: 0, chat: Math.random() * 9 }; p.mind.mag = ITEMS[p.mind.weapon]?.mag || 0;
    if (o.dye) p.dye = new THREE.Color(o.dye); p.pos.set(x, groundAt(x, z), z); if (o.yaw !== undefined) p.yaw = o.yaw; this.list.push(p); return p;
  }
  remove(p) { const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1); if (p.rag) this.sb.rags.stop(p); p.gone = true; p.reachL = p.reachR = null; }
  clear(team) { for (const p of [...this.list]) if (!team || p.mind.team === team) this.remove(p); }
  /** Is anything solid between two points? Only the buildings near the player exist, which is where it matters. */
  clearLine(a, b) { const { R, world } = this.sb.phys, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1; return !world.castRay(new R.Ray(a, { x: dx / l, y: dy / l, z: dz / l }), l - 0.3, true, R.QueryFilterFlags.ONLY_FIXED); }
  /** What everyone aims for: the player's chest, or the driver's window. */
  get mark() { const g = this.g, f = g.focus; return (this._m ||= V()).set(f.x, f.y + (g.car ? g.car.spec.belt + 0.12 : 1.18), f.z); }

  update(dt, focus) { this.t += dt; for (const p of [...this.list]) if (p.gone || (p.hp <= 0 && p.rag?.age > 40)) this.remove(p); void focus; }
  /** One person's turn, called from the crowd update once they are on their feet. */
  think(p, dt, focus, d) {
    const m = p.mind, g = this.g, sb = this.sb, S = STYLE[m.out ? m.weapon : 'fists'] || STYLE.fists; m.t -= dt; p.dodge.multiplyScalar(Math.exp(-dt * 5)); p.pos.addScaledVector(p.dodge, dt); p.hot = Math.max(0, (p.hot || 0) - dt); const ease = (k, v, r) => { p[k] = (p[k] || 0) + (v - (p[k] || 0)) * Math.min(1, dt * r); };
    if (p.stun > 0) { m.burst = 0; p.stun -= dt; p.move *= 0.85; m.aim *= 0.9; this.hold(p, dt); return; } const T = this.mark, dx = T.x - p.pos.x, dz = T.z - p.pos.z, D = Math.hypot(dx, dz) || 0.01;
    if (m.t < 0) { m.t = 0.22 + Math.random() * 0.12; m.los = D < 75 && this.clearLine({ x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }, T); }
    if (!m.mad || sb.out) { m.aim = Math.max(0, m.aim - dt * 3); m.burst = 0; ease('guard', 0, 5); this.idle(p, dt); this.hold(p, dt); return; }
    const hand = melee(m.out ? m.weapon : 'fists'), far = m.los ? S[0] * (g.car ? 1.5 : 1) : 0.8; let wx = 0, wz = 0, sp = 0; m.see = m.los ? 0 : m.see + dt; ease('guard', hand && D < 7 ? 1 : 0, 6); p.talk = 0;
    if (hand && g.car && D > 3) { sp = 0; if (D < 16) { wx = dx / D; wz = dz / D; sp = 4.2; } } else if (m.goal && !m.los) { wx = m.goal.x - p.pos.x; wz = m.goal.z - p.pos.z; const l = Math.hypot(wx, wz); if (l < 1.5) sp = 0; else { wx /= l; wz /= l; sp = 4.4; } }
    else if (D > far * (m.los ? 1.15 : 1)) { wx = dx / D; wz = dz / D; sp = D > far + 6 || hand ? 4.6 : 2.4; } else if (!hand && D < far * 0.35) { wx = -dx / D; wz = -dz / D; sp = 2; } else if (!hand) { m.walk = (m.walk || 0) - dt; if (m.walk < 0) { m.walk = 1.2 + Math.random() * 2; m.side = Math.random() < 0.3 ? 0 : -Math.sign(m.side || 1); } wx = (dz / D) * m.side; wz = (-dx / D) * m.side; sp = m.side ? 1.3 : 0; }
    this.go(p, dt, wx, wz, sp); const face = sp > 3 && !(m.los && !hand) ? Math.atan2(-wx, -wz) : Math.atan2(-dx, -dz); p.yaw += wrap(face - p.yaw) * Math.min(1, dt * 9); p.look = null;
    if (hand) { p.swing -= dt; if (D < S[0] + 0.35 && p.swing < 0 && !g.car && Math.abs(focus.y - p.pos.y) < 1.4) { p.swing = 0.8 + Math.random() * 0.6; p.atk = 0.36; p.hand = m.out && m.weapon !== 'fists' ? 1 : -p.hand; const w = m.weapon, armed = m.out && w !== 'fists'; setTimeout(() => { const f = g.focus; if (p.rag || p.gone || p.hp <= 0 || g.car || Math.hypot(f.x - p.pos.x, f.z - p.pos.z) > S[0] + 0.55) return; g.audio.punch(armed ? 1.3 : 1); sb.hurt(armed ? (w === 'knife' ? 17 : 15) : 8, p.pos); g.pitch += 0.05; g.yaw += (Math.random() - 0.5) * 0.14; g.shake = 0.4; }, 150); } this.hold(p, dt); return; }
    // Guns: raise, let the sights settle, fire a burst, breathe.
    const ready = m.los && D < 62 && Math.abs(wrap(Math.atan2(-dx, -dz) - p.yaw)) < 0.5; if (!ready) m.burst = 0; m.aim = clamp(m.aim + (ready ? dt * 2.6 : -dt * 1.6), 0, 1); m.cool -= dt;
    if (m.mag <= 0) { m.mag = ITEMS[m.weapon].mag; m.cool = Math.min(3.2, ITEMS[m.weapon].reload + 0.6); m.burst = 0; if (D < 25) g.audio.gunClick('magIn'); }
    if (ready && m.aim > 0.92 && m.cool <= 0 && !sb.dev.ceasefire) { if (m.burst <= 0 && this.list.filter((o) => o.mind.burst > 0 && !o.rag && o.hp > 0).length >= 3 + (this.g.sb.police?.stars > 3 ? 1 : 0)) { m.cool = 0.3 + Math.random() * 0.5; this.hold(p, dt); return; } if (m.burst <= 0) m.burst = Math.ceil(S[1] * (0.6 + Math.random() * 0.8)); this.shoot(p, T, D, S); m.burst--; m.mag--; m.cool = m.burst > 0 ? 60 / ITEMS[m.weapon].rpm * 1.15 : S[2] * (0.7 + Math.random() * 0.9); }
    this.hold(p, dt);
  }
  /** Steps towards a direction, feeling along walls and keeping off each other's toes. */
  go(p, dt, x, z, sp) {
    sp *= pace(p);
    const m = p.mind, { R, world } = this.sb.phys; if (sp > 0.1) { m.feel = (m.feel || 0) - dt; if (m.feel < 0) { m.feel = 0.18; const free = (a) => { const c = Math.cos(a), s = Math.sin(a), nx = x * c - z * s, nz = x * s + z * c; return !world.castRay(new R.Ray({ x: p.pos.x, y: p.pos.y + 0.7, z: p.pos.z }, { x: nx, y: 0, z: nz }), 1.5, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, this.g.walker.col); }; m.bend = 0; if (!free(0)) for (const a of [0.6, 1.1, 1.6, 2.2]) { if (free(a * m.side)) { m.bend = a * m.side; break; } if (free(-a * m.side)) { m.bend = -a * m.side; m.side = -m.side; break; } } } if (m.bend) { const c = Math.cos(m.bend), s = Math.sin(m.bend); [x, z] = [x * c - z * s, x * s + z * c]; } }
    p.cur = (p.cur || 0) + (sp - (p.cur || 0)) * Math.min(1, dt * 7); if (p.cur > 0.05 && sp > 0) { m.dx = x; m.dz = z; } p.pos.x += (m.dx || 0) * p.cur * dt; p.pos.z += (m.dz || 0) * p.cur * dt; for (const o of this.list) { if (o === p || o.rag) continue; const ax = p.pos.x - o.pos.x, az = p.pos.z - o.pos.z, q = Math.hypot(ax, az); if (q < 0.7 && q > 0.001) { p.pos.x += (ax / q) * (0.7 - q) * 0.3; p.pos.z += (az / q) * (0.7 - q) * 0.3; } }
    const back = p.cur > 0.4 && Math.cos(p.yaw) * -(m.dz || 0) - Math.sin(p.yaw) * (m.dx || 0) < -0.3 ? -1 : 1; p.move = p.cur > 3 ? 1.7 : Math.min(1, p.cur / 1.4); p.phase += p.cur * (p.cur > 3 ? 2.7 : 4) * dt * back; p.pos.y += (groundAt(p.pos.x, p.pos.z) - p.pos.y) * Math.min(1, dt * 12);
  }
  /** Hanging about: a loose circle, somebody always talking, a few of them smoking. */
  idle(p, dt) { const m = p.mind, h = m.home; if (!h) { this.go(p, dt, 0, 0, 0); return; } const x = h.x - p.pos.x, z = h.z - p.pos.z, l = Math.hypot(x, z); if (l > 0.35) { this.go(p, dt, x / l, z / l, l > 8 ? 3.2 : 1.3); p.yaw += wrap(Math.atan2(-x, -z) - p.yaw) * Math.min(1, dt * 6); p.talk = 0; return; } this.go(p, dt, 0, 0, 0); p.yaw += wrap(h.yaw - p.yaw) * Math.min(1, dt * 4); m.chat -= dt; if (m.chat < -4 - p.seed * 4) m.chat = 3 + Math.random() * 9; p.talk = (p.talk || 0) + ((m.chat < 0 ? 0.8 : 0) - (p.talk || 0)) * Math.min(1, dt * 3); p.look = [Math.sin(this.t * 0.4 + p.seed * 20) * 0.5, 0.02]; if (m.smokes && Math.sin(this.t * 0.9 + p.seed * 30) > 0.985) { const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); this.sb.parts.puff(p.pos.x + f.x * 0.2, p.pos.y + 1.6 * p.h, p.pos.z + f.z * 0.2, f.x * 0.5, 0.15, f.z * 0.5, 0.06, 0.22, 2.2, 0, -0.1, 9); } }

  /** Points the hands at the weapon, raised when aiming and across the body when not. */
  hold(p, dt) {
    const m = p.mind; p.reachL = p.reachR = null; if (!m.out || m.weapon === 'fists' || p.rag) return; const d = ITEMS[m.weapon]; m.back = Math.max(0, (m.back || 0) - dt * 7); if (d.cls === 'melee') return; const a = m.aim * m.aim * (3 - 2 * m.aim), h = p.h, T = this.mark, run = p.cur > 3 ? 1 : 0, flat = Math.hypot(T.x - p.pos.x, T.z - p.pos.z), pt = clamp(Math.atan2(T.y - p.pos.y - 1.42 * h, flat), -0.9, 0.9), yw = wrap(Math.atan2(-(T.x - p.pos.x), -(T.z - p.pos.z)) - p.yaw), short = d.off === 'pistol';
    const up = V(short ? 0.05 : 0.13, 1.42 * h, short ? -0.5 : -0.3), low = V(short ? 0.12 : 0.1, (short ? 0.98 : 1.08) * h, short ? -0.32 : -0.26), at = low.lerp(up, a).add(V(0, 0, m.back * 0.05)), q = E(-0.95 + run * 0.3, short ? 0.1 : 0.55, 0).slerp(E(pt + m.back * 0.07, clamp(yw, -0.6, 0.6), 0), a), R = GRIP.clone().applyQuaternion(q).add(at), L = (short ? CUP.clone() : UNDER.clone().add(V(...(Array.isArray(d.off) ? d.off : [0, 0, -0.26])))).applyQuaternion(q).add(at), rq = q.clone().multiply(GRIPQ), lq = q.clone().multiply(short ? CUPQ : UNDERQ);
    p.reachR = { w: 1, p: [R.x / h, R.y / h, R.z / h], q: rq.toArray(), curl: 1.05 }; if (!short || a > 0.4) p.reachL = { w: short ? (a - 0.4) / 0.6 : 1, p: [L.x / h, L.y / h, L.z / h], q: lq.toArray(), curl: 0.8 };
  }
  muzzle(p) { const d = ITEMS[p.mind.weapon], o = V(); if (!p.M || !this.held(p, M)) return o.set(p.pos.x, p.pos.y + 1.45, p.pos.z); return o.set(...(d.muzzle || [0, 0.04, -0.3])).applyMatrix4(M); }
  /** Where the weapon is, worked back from the hand that carries it. */
  held(p, out) { if (!p.bq) return false; const b = 17; Q.set(p.bq[b * 4], p.bq[b * 4 + 1], p.bq[b * 4 + 2], p.bq[b * 4 + 3]).multiply(GRIPI); P.copy(GRIP).negate().applyQuaternion(Q); P.x += p.pos.x + p.bp[b * 3]; P.y += p.pos.y + p.bp[b * 3 + 1]; P.z += p.pos.z + p.bp[b * 3 + 2]; out.compose(P, Q, ONE); return true; }
  shoot(p, T, D, S) {
    const m = p.mind, d = ITEMS[m.weapon], o = this.muzzle(p), g = this.g; m.back = 1; g.audio.shotAt(d.snd, o, D); this.sb.guns.flash(o, 0.05, 30); this.sb.parts.puff(o.x, o.y, o.z, 0, 0.4, 0, 0.12, 0.95, 0.06, 1, 0, 0.6); this.sb.parts.puff(o.x, o.y, o.z, 0, 0.5, 0, 0.08, 0.12, 0.7);
    // Harder to hit when far away, moving fast, or when the shooter is hurried; easier when you stand still.
    const v = g.car ? Math.abs(g.car.drive?.speed || 0) : g.walker.speed || 0, miss = (0.012 + 0.03 * (1 - m.acc)) * (1 + v * (g.car ? 0.05 : 0.16)) * (p.cur > 1 ? 1.4 : 1) * (1 + (p.inj?.arm || 0) * 1.5), n = d.pellets || 1; for (let k = 0; k < n; k++) { const dir = T.clone().sub(o).normalize(), s = miss + (d.pellets ? 0.05 : 0); dir.x += (Math.random() - 0.5) * 2 * s; dir.y += (Math.random() - 0.5) * 1.4 * s; dir.z += (Math.random() - 0.5) * 2 * s; this.ray(p, o, dir.normalize(), d, S[3]); }
  }
  /** One round from somebody else's gun, wherever it ends up. */
  ray(p, o, dir, d, dmg) {
    const g = this.g, sb = this.sb, h = sb.trace(o, dir, 150, undefined, p); let end = h ? h.at : o.clone().addScaledVector(dir, 120), t = h ? h.t : 150; if (!g.car) { const f = g.walker.pos, w = V(f.x - o.x, 0, f.z - o.z), k = w.x * dir.x + w.z * dir.z, fl = Math.hypot(dir.x, dir.z) || 1, near = k / (fl * fl); if (near > 0 && near < t) { const x = o.x + dir.x * near - f.x, z = o.z + dir.z * near - f.z, y = o.y + dir.y * near - f.y; if (x * x + z * z < 0.09 && y > 0 && y < 1.8) { sb.hurt(dmg * (y > 1.5 ? 1.7 : 1), o); g.audio.thud(); if (d.stun) { g.walker.vel.multiplyScalar(0.15); g.shake = 0.8; } sb.guns.trace(o, o.clone().addScaledVector(dir, near - 0.4)); return; } if (Math.hypot(x, z) < 1.4) g.audio.whizz?.(); } }
    sb.guns.trace(o, end); if (!h) return; const mate = h.person && h.person.mind?.team === p.mind?.team && h.person.mind; if (mate) return; if (h.car === g.car && h.car) { const l = sb.damage.toLocal(h.car, h.at.x, h.at.y, h.at.z); sb.bullet(h, dir, { ...d, dmg: d.dmg * 0.4, push: d.push * 0.3 }, p); if (l.y > h.car.spec.belt - 0.12 && Math.random() < 0.4) sb.hurt(dmg * 0.7, o); return; } sb.bullet(h, dir, { ...d, dmg: d.dmg * 0.6 }, p);
  }
  /** Puts a weapon in every hand that carries one. Runs after the crowd has been posed. */
  draw(cam) {
    for (const k in this.pools) this.pools[k].count = 0; for (const p of this.list) { const w = p.mind.weapon; if (!p.mind.out || w === 'fists' || p.rag || p.gone || !p.M || p.pos.distanceTo(cam.position) > 110) continue; let m = this.pools[w]; if (!m) { m = this.pools[w] = new THREE.InstancedMesh(itemGeometry(w), isGun(w) ? this.sb.guns.gunMat : this.sb.guns.mat, 16); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; this.g.scene.add(m); m.count = 0; } if (m.count < 16 && this.held(p, M)) { m.setMatrixAt(m.count++, M); } }
    for (const k in this.pools) { const m = this.pools[k]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }
  }
  /** Whatever they were carrying falls where they do. */
  disarm(p) { const m = p.mind, w = m?.weapon; if (!w || w === 'fists' || m.dropped) return; m.dropped = true; m.out = false; if (this.g.focus.distanceTo?.(p.pos) > 60 || Math.random() < 0.25) return; const d = ITEMS[w]; this.sb.guns.lay(w, 1, V(p.pos.x, p.pos.y + 1, p.pos.z), V((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2), d.cls === 'gun' ? { mag: Math.ceil(d.mag * Math.random()), ammo: Math.ceil(d.mag * (0.5 + Math.random())) } : {}); }
}
