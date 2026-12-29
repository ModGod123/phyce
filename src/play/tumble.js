import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How much a hit from a car at v metres a second hurts. A crawl only knocks you over; 25 m/s is usually the end. */
export const carHurt = (v, mass = 1500) => Math.pow(Math.max(0, v - 2.5), 1.35) * 1.45 * Math.min(1.5, Math.pow(mass / 1500, 0.25));

/** The player knocked off their feet: a real ragdoll, watched from outside, then back up from however they landed. */
export class Tumble {
  constructor(g, sb) { this.g = g; this.sb = sb; this.on = false; this.cool = 0; this.at = V(); }
  get body() { return this.g.people.player; }
  start(vel, hurt = 0, from = null) {
    const g = this.g, p = this.body, w = g.walker; if (this.on) { if (p.rag) for (const b of p.rag.bodies) { const m = b.mass(); b.applyImpulse({ x: vel.x * m * 0.6, y: vel.y * m * 0.6, z: vel.z * m * 0.6 }, true); } this.sb.hurt(hurt, from); return; }
    if (g.car || g.home.at || g.mover || g.forest.on || this.sb.out || g.home.seat) { this.sb.hurt(hurt, from); return; }
    p.pos.copy(g.feet || w.pos); Object.assign(p, { yaw: g.yaw, base: null, seat: null, sit: 0, reachL: null, reachR: null, up: 1, fromT: 0, hp: 100, cuts: null, wounds: null, show: true, M: null, atk: 0, guard: 0 }); this.on = true; this.t = 0; this.rising = false; this.cool = 1; w.enable(false); g.sb.guns.use = null; g.sb.guns.reloadT = 0;
    this.sb.rags.start(p, V(w.vel.x * 0.4 + vel.x, Math.max(0.4, vel.y), w.vel.z * 0.4 + vel.z), 5); w.vel.set(0, 0, 0); g.shake = Math.max(g.shake, 0.8); g.audio.thud(); if (hurt > 8) this.sb.gore.hit(p, V(p.pos.x, p.pos.y + 1, p.pos.z), vel.clone().normalize(), Math.min(60, hurt), 60, { blunt: true }); this.sb.hurt(hurt, from);
  }
  /** Puts everything back as it was, wherever the body is. */
  stop() { const p = this.body, w = this.g.walker; if (p.rag) this.sb.rags.stop(p); Object.assign(p, { up: 1, fromT: 0, from: null, panic: 0, cuts: null, wounds: null, bleed: 0, hp: 100 }); if (!this.on) return; this.on = this.rising = false; this.cool = 1.2; if (!this.g.car) { w.teleport(p.pos.x, Math.max(0, p.pos.y) + 0.05, p.pos.z); w.enable(true); } }
  update(dt) {
    const g = this.g, p = this.body, w = g.walker; this.cool = Math.max(0, this.cool - dt); if (this.on) {
      this.t += dt; if (p.gone) { p.gone = false; p.pos.set(47, 0.2, 30); this.stop(); return; } if (p.rag) { const o = p.rag.origin; this.at.set(o.x, o.y, o.z); w.pos.set(o.x, Math.max(0, o.y - 0.9), o.z); w.prev.copy(w.pos); (g.feet ||= V()).copy(w.pos); if (this.sb.out) return; if ((this.t > 1.3 && p.rag.still > 0.45) || this.t > 7) { g.people.getUp(p); p.panic = 0; this.rising = true; g.yaw = p.yaw; } return; }
      p.fromT = Math.max(0, p.fromT - dt * 2.4); p.up = Math.min(1, p.up + dt / 1.35); w.pos.copy(p.pos); w.prev.copy(p.pos); g.feet?.copy(p.pos); this.at.lerp(V(p.pos.x, p.pos.y + 0.9, p.pos.z), Math.min(1, dt * 5)); if (p.up >= 1) { g.yaw = p.yaw; g.pitch = 0; this.stop(); } return;
    }
    const live = g.playing && !g.car && !g.home.at && !g.mover && !g.forest.on && !this.sb.out; if (!live) { w.fell = 0; return; }
    // Long falls end badly unless a jumping cheat is on.
    if (w.fell > 0) { const v = w.fell; w.fell = 0; if (v > 11.5 && !(this.sb.dev.jump > 1) && this.sb.dev.gravity <= 1) { this.start(V(w.vel.x, 0.6, w.vel.z), Math.pow(v - 10, 1.5) * 6); return; } } if (this.cool > 0 || this.sb.dev.fly) return;
    const q = w.pos; for (const c of g.fleet.cars) {
      const v = Math.abs(c.speed); if (v < 2.6) continue; const x = q.x - c.pos.x, z = q.z - c.pos.z; if (x * x + z * z > 70 || Math.abs(q.y - c.pos.y) > 1.6) continue; const fx = -Math.sin(c.yaw ?? 0), fz = -Math.cos(c.yaw ?? 0), ah = x * fx + z * fz, sd = -x * fz + z * fx, s = c.spec; if (ah * Math.sign(c.speed || 1) > s.L / 2 + 0.42 + v * 0.06 || Math.abs(ah) > s.L / 2 + 0.42 + (ah * c.speed > 0 ? v * 0.06 : 0) || Math.abs(sd) > s.W / 2 + 0.3) continue;
      const b = this.sb.bodyOf(c), lv = c.mode === 'loose' && b ? b.linvel() : { x: fx * c.speed, z: fz * c.speed }, close = (lv.x - w.vel.x * 0.5) * x + (lv.z - w.vel.z * 0.5) * z; if (close < 0 && Math.abs(ah) > s.L / 2) continue; const front = Math.abs(ah) > s.L / 2 - 0.5 ? 1 : 0.55, k = v * front, low = s.hood < 1.15; // a low bonnet scoops you up, a tall one throws you forward
      this.start(V(lv.x * 0.8 * front + -fz * Math.sign(sd || 1) * k * 0.14, 1.1 + k * (low ? 0.24 : 0.1), lv.z * 0.8 * front + fx * Math.sign(sd || 1) * k * 0.14), carHurt(k, s.mass), c.pos); if (c.mode === 'traffic') { c.speed *= 0.35; c.brake = 1; g.audio.horn?.(c.pos); } this.sb.damage.dent(c, V(q.x, 0.8, q.z), -lv.x * 0.0022, -0.02, -lv.z * 0.0022, 0.35, b); if (v > 11) this.sb.damage.crack(c, 0, 0.45); g.audio.punch(1.5); return;
    }
  }
}
