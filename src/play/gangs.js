import * as THREE from 'three';
import { inPark } from '../world/city.js';
import { ITEMS } from './items.js';
// Four invented gangs, each with its color, its corner of the city, and what it carries.
export const GANGS = [
  { id: 'moss', name: 'Moss Street', color: '#39704a', at: [-200, 100], arms: ['pistol', 'bat', 'smg', 'pistol', 'knife', 'sawnoff'] },
  { id: 'lantern', name: 'Nine Lanterns', color: '#96302c', at: [200, -100], arms: ['smg', 'pistol', 'knife', 'revolver', 'bat', 'smg'] },
  { id: 'harbor', name: 'Harbor Kings', color: '#b98a2c', at: [300, 200], arms: ['shotgun', 'bat', 'battle', 'pistol', 'bat', 'revolver'] },
  { id: 'violet', name: 'The Violets', color: '#64488f', at: [-100, -200], arms: ['pistol', 'smg', 'pistol', 'knife', 'shotgun', 'bat'] },
];
const KINDS = ['g1', 'g2', 'g3', 'g2', 'g1', 'g3'], TALK = ['“You lost?”', '“Wrong corner, friend.”', '“Oh, it’s like that?”', '“Get him!”'];

/** Crews that stand on their own corners. Leave them alone and they leave you alone; hurt one and you have all of them. */
export class Gangs {
  get on() { return this.sb.cfg.gangs || !!this.g.story?.on; }
  constructor(game, sb) { this.g = game; this.sb = sb; this.crews = GANGS.map((d) => ({ d, x: 0, z: 0, men: [], mad: 0, rest: 0, away: 0, beaten: false })); for (const c of this.crews) this.corner(c); this.wt = 0; }
  /** A spot on the pavement at one corner of the gang's block. */
  corner(c) { const [x, z] = c.d.at; for (let k = 0; k < 4; k++) { const sx = k % 2 ? 1 : -1, sz = k > 1 ? 1 : -1; c.x = x + sx * 36.9; c.z = z + sz * 36.9; if (!inPark(c.x, c.z)) return; } }
  /** Turf reaches a little past the block; the HUD names it. */
  turf(p) { return this.on ? this.crews.find((c) => Math.abs(p.x - c.d.at[0]) < 58 && Math.abs(p.z - c.d.at[1]) < 58) || null : null; }
  spawn(c) { const n = 5 + Math.floor(Math.random() * 2); c.men = []; for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, r = 1.35 + (k % 2) * 0.35, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, p = this.sb.combat.add(KINDS[k % 6], x, z, { team: c.d.id, weapon: c.d.arms[k % 6], dye: c.d.color, hp: 120, acc: 0.42, home: { x, z, yaw: Math.atan2(x - c.x, z - c.z) }, yaw: Math.atan2(x - c.x, z - c.z) }); p.mind.smokes = k % 3 === 0; p.gang = c; c.men.push(p); } c.beaten = false; c.mad = 0; }
  clear(c) { for (const p of c.men) this.sb.combat.remove(p); c.men = []; c.mad = 0; c.keep = false; }
  calm() { for (const c of this.crews) { c.mad = 0; for (const p of c.men) { p.mind.mad = p.mind.out = false; } } }
  /** Fists are answered with fists; a gun, or enough time, brings out the guns. */
  provoke(c, armed) { if (!c || !this.on) return; if (!c.mad) { c.mad = 1; c.clock = 0; this.g.emit('toast', `${TALK[Math.floor(Math.random() * TALK.length)]} ${c.d.name} ${c.d.name.startsWith('The') ? 'are' : 'is'} after you.`); for (const p of c.men) if (!p.rag && p.hp > 0) { p.mind.cool = 0.5 + Math.random(); p.mind.mad = true; } } if (armed) c.mad = 2; c.away = 0; }
  bring(i) { const c = this.crews[i], f = this.g.focus, d = this.g.fwd, l = Math.hypot(d.x, d.z) || 1; this.clear(c); c.x = f.x + (d.x / l) * 8; c.z = f.z + (d.z / l) * 8; c.moved = true; this.spawn(c); }
  update(dt) {
    const g = this.g, f = g.focus, sb = this.sb; if (!this.on) { for (const c of this.crews) if (c.men.length) this.clear(c); return; } this.wt -= dt; const gun = ITEMS[sb.guns.id].cls === 'gun' && sb.guns.last < 6;
    for (const c of this.crews) {
      const D = Math.hypot(c.x - f.x, c.z - f.z), alive = c.men.filter((p) => p.hp > 0 && !p.gone); c.rest -= dt; if (!c.men.length) { if (c.moved) { c.moved = false; this.corner(c); } else if (D < 150 && D > 24 && c.rest <= 0) this.spawn(c); continue; } if (D > 205 && !c.mad && !c.keep) { this.clear(c); continue; }
      if (!alive.length) { if (!c.beaten) { c.beaten = true; c.mad = 0; c.rest = 240; g.emit('toast', `${c.d.name} ${c.d.name.startsWith('The') ? 'are' : 'is'} beaten. Pick up what they dropped.`); const at = c.men.at(-1)?.pos; if (at) for (const [id, n] of [['joint', 3], ['pipe', 1], ['molotov', 2]]) sb.guns.lay(id, n, new THREE.Vector3(at.x, at.y + 1, at.z), new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5)); } if (D > 110) this.clear(c); continue; }
      if (c.mad) { c.clock += dt; if (c.mad < 2 && (gun || c.clock > 9 || alive.length < c.men.length - 1)) c.mad = 2; const near = alive.some((p) => p.mind.los || p.pos.distanceTo(f) < 40); c.away = near ? 0 : c.away + dt; if (c.away > 14 && !c.keep) { c.mad = 0; for (const p of alive) p.mind.mad = p.mind.out = false; g.emit('toast', `You lost ${c.d.name}.`); continue; } for (const p of alive) { const m = p.mind; m.mad = true; const club = ITEMS[m.weapon].cls === 'melee'; if (!m.out && (club || c.mad > 1)) { m.out = true; m.aim = 0; } } }
      else if (D < 9 && !g.car) { for (const p of alive) { const a = p.pos.distanceTo(f); if (a < 5 && !p.rag) { const w = Math.atan2(-(f.x - p.pos.x), -(f.z - p.pos.z)) - p.yaw; p.look = [Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(w), Math.cos(w)))), 0.02]; } } if (this.wt < 0 && !c.warned) { this.wt = 20; c.warned = true; g.emit('toast', `${c.d.name}: ${TALK[Math.floor(Math.random() * 2)]}`); }
        // Pointing a gun at them counts.
        if (sb.guns.def.cls === 'gun' && sb.guns.aim > 0.6) { c.poked = (c.poked || 0) + dt; if (c.poked > 1.6) this.provoke(c, true); } else c.poked = 0; } else if (D > 40) c.warned = false;
    }
  }
}
