import * as THREE from 'three';
import { legs } from '../world/anim.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), cap = (x) => Math.min(1, Math.max(0, x)), dice = (p) => Math.random() < p;
/** How people take a hit. Where it lands decides what they do, and what it leaves them with: a limp, a dead arm, a slow bleed. */
export class Reflex {
  constructor(g, sb) { this.g = g; this.sb = sb; }
  get k() { return this.sb.cfg.react; }
  /** Trunk, limb or head, from where the joints really are. */
  part(p, at) { return this.sb.gore.limb(p, at) || (p.bp && at.y - p.pos.y < p.bp[4] + 0.07 ? 'gut' : 'chest'); }
  /** Marks a limb as hurt. Bosses and armor shrug off most of it. */
  wound(p, where, n) { const I = (p.inj ||= { legL: 0, legR: 0, arm: 0, gut: 0 }); I[where] = Math.min(1.6, I[where] + (n * Math.min(1.5, this.k)) / (p.tough || 1)); return I[where]; }
  /** Somebody on their feet was hit and lived. */
  hit(p, at, dir, dmg, push = 60, mine = true) {
    const K = this.k; if (!(K > 0) || p.wizard || p.rag || p === this.g.people.player || p.sit) return; const part = this.part(p, at), n = dmg / 45, big = (p.tough || 1) > 2, fast = (p.cur || 0) > 2.5, hold = (where, t) => { p.clutch = { at: where, t }; }, fall = (c) => dice(Math.min(0.95, c * K) / (p.tough || 1));
    let drop = false; if (/leg|shin/.test(part)) { const s = part.endsWith('L') ? 'legL' : 'legR'; this.wound(p, s, n); drop = fall(0.2 + n * 0.35 + (fast ? 0.35 : 0)) || (p.inj.legL > 0.6 && p.inj.legR > 0.6); hold(s, 5); if (!drop) this.reel(p, dir, 0.45, 0.6); }
    else if (/arm|fore/.test(part)) { this.wound(p, 'arm', n); hold(part.endsWith('L') ? 'armL' : 'armR', 9); if (p.mind?.out && !big && fall((0.3 + n * 0.35) * (part.endsWith('R') ? 1.3 : 0.6))) { this.sb.combat.disarm(p); p.mind.weapon = 'fists'; p.reachL = p.reachR = null; } this.reel(p, dir, 0.4, 0.55); }
    else if (part === 'head') { hold('head', 4); drop = fall(0.4); if (!drop) this.reel(p, dir, 1.1, 0.9); }
    else if (part === 'gut') { this.wound(p, 'gut', n); hold('gut', 14); drop = fall(0.12 + Math.max(0, dmg - 50) / 90); if (!drop) this.reel(p, dir, 0.95, 0.75); }
    else { if (dice(0.6)) hold('chest', 6); drop = fall(0.06 + Math.max(0, dmg - 45) / 80); if (!drop) this.reel(p, dir, 0.65, 0.9); }
    if (p.inj) p.inj.mine ||= mine; if (!drop) return; const c = p.cur || 0, r = this.sb.knock(p, V(-Math.sin(p.yaw) * c + dir.x * 0.7, 0.1, -Math.cos(p.yaw) * c + dir.z * 0.7), 1.4 + Math.random() * 1.6 + legs(p), 0.8); this.sb.rags.hit(r, at, { x: dir.x * push * 0.4, y: 0, z: dir.z * push * 0.4 });
  }
  /** Knocked back a few steps, trying to stay up. */
  reel(p, dir, dur, k) { if ((p.tough || 1) > 2) { dur *= 0.4; k *= 0.5; } const l = Math.hypot(dir.x, dir.z) || 1; p.reel = { x: dir.x / l, z: dir.z / l, t: 0, dur: dur * (0.8 + Math.random() * 0.5), k: k * Math.min(1.5, this.k) }; }
  /** A killing shot to the body: some people stay on their feet for a last few steps. True if this one does. */
  last(p, at, dir, dmg, head) {
    const K = this.k; if (!(K > 0) || head || dmg > 80 || p.rag || p.sit || p.dying || (p.up ?? 1) < 1 || !p.M || !dice(0.5 * Math.min(1.5, K))) return false; const part = this.part(p, at); if (/leg|shin|head/.test(part)) return false; p.dying = 0.6 + Math.random() * 1.2; this.reel(p, dir, p.dying, 0.85); p.reel.dur = p.dying; p.clutch = { at: part === 'gut' ? 'gut' : 'chest', t: 9 }; p.fight = false; p.freeze = p.stun = 0; p.reachL = p.reachR = null; return true;
  }
  /** One person's injuries for this frame. True while they are too busy to do anything else. */
  tick(p, dt, fast, focus) {
    const I = p.inj; if (!I && !p.reel && !p.dying && !p.clutch) return false; const P = this.g.people, ease = (a, b, r) => (a || 0) + (b - (a || 0)) * Math.min(1, dt * r);
    if ((p.up ?? 1) < 1) p.reel = null; // a stagger ends when they fall
    if (p.clutch) { p.clutch.t -= dt; p.clutchK = ease(p.clutchK, p.clutch.t > 0 ? 1 : 0, 7); if (p.clutch.t <= 0 && p.clutchK < 0.02) p.clutch = null; } if (I) { p.limp ||= [0, 0]; p.limp[0] = ease(p.limp[0], cap(I.legL), 5); p.limp[1] = ease(p.limp[1], cap(I.legR), 5); if (p.hp > 0 && (I.gut > 1 || I.crawl)) { p.hp -= dt * 1.5; if (p.hp <= 0) { p.dying = 0.01; if (I.mine) this.sb.harm(p, 'shooting'); else if (p.mind) this.sb.combat.disarm(p); } } }
    const R = p.reel, w = R ? Math.sin(Math.PI * Math.min(1, 0.18 + (R.t / R.dur) * 0.82)) * R.k : 0, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), S = (p.sway ||= { f: 0, s: 0, w: 0 }); S.w = ease(S.w, w, 14); if (R) { S.f = R.x * fx + R.z * fz; S.s = -R.x * fz + R.z * fx; }
    if ((R || p.dying || I?.crawl) && P.struck(p, fast)) return true;
    if (R) {
      R.t += dt; const u = R.t / R.dur, sp = Math.max(0, 1 - u) * 2.3 * R.k * (P.blocked?.(p, R.x, R.z) ? 0 : 1); p.pos.x += R.x * sp * dt; p.pos.z += R.z * sp * dt; p.cur = 0; p.move = Math.min(0.9, sp * 0.6); p.phase += (S.f < -0.2 ? -1 : 1) * sp * 4.4 * dt; if (u >= 1) p.reel = null; if (!p.dying) return true;
    }
    if (p.dying) { p.dying -= dt; if (p.dying <= 0) { p.dying = 0; this.sb.knock(p, V(S.f * fx * 0.8, -0.2, S.f * fz * 0.8), 9, 0.55); } return true; }
    // Legs that won't carry them: they drag themselves away instead of getting up.
    if (I && !I.crawl && (p.up ?? 1) < 0.1 && legs(p) > 1.25) { I.crawl = true; if (!p.prone) { p.prone = true; p.yaw = wrap(p.yaw + Math.PI); const q = p.from; if (q) q.set([-q[2], -q[3], q[0], q[1]]); } }
    if (I?.crawl) { p.up = 0.02; p.fromT = Math.max(0, (p.fromT || 0) - dt * 1.6); const pull = Math.max(0, Math.sin(p.phase * 2)), sp = 0.75 * pull * (P.blocked?.(p, fx, fz) ? 0 : 1); p.yaw += wrap(Math.atan2(-(p.pos.x - focus.x), -(p.pos.z - focus.z)) - p.yaw) * Math.min(1, dt * 0.6); p.phase += dt * 1.9; p.pos.x += fx * sp * dt; p.pos.z += fz * sp * dt; p.move = p.cur = 0; p.reachL = p.reachR = null; if (p.mind?.out) { this.sb.combat.disarm(p); p.mind.weapon = 'fists'; } return true; }
    return false;
  }
}

