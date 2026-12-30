import { MathUtils } from 'three';
import { RollTable, grade, total } from '../play/roll.js';
import { SPOTS } from './den.js';

const { clamp } = MathUtils;

/** Rolling nightjar at the long table: the same hands and papers as at home, for goods to sell. */
export class NightRoll extends RollTable {
  constructor(g, deal) { super(g, SPOTS.roll); this.deal = deal; this.place = 'den'; this.root.rotation.y = -Math.PI / 2; this.strain = 'nightjar'; this.size = 'king'; this.sow(); }
  short() { return this.deal.st?.goods.nightjar.n ? null : 'You need a bag of nightjar to roll'; }
  prompt(p) { const n = this.deal.st?.goods.nightjar.n || 0; return this.g.home.at === 'den' && Math.abs(p.z - this.at.z) < 0.45 && p.x > this.at.x - 1.9 ? { text: n ? 'Roll a bag of nightjar' : 'The rolling tray', go: () => this.begin() } : null; }
  begin() { const no = this.short(); if (no) { this.g.emit('toast', no); return; } this.on = true; this.camK = 0; this.root.visible = true; this.fresh(); this.g.setMode('roll'); this.g.audio.click(1); }
  fresh() { if (this.step === 'done' && this.on && this.short()) { this.end(); return; } super.fresh(); }
  point(dt) { const C = this.eye || this.g.camera, P = this.p; this.ray.setFromCamera({ x: this.mx || 0, y: this.my ?? -0.3 }, C); const q = this.root.quaternion.clone().invert(), o = this.ray.ray.origin.clone().sub(this.at).applyQuaternion(q), d = this.ray.ray.direction.clone().applyQuaternion(q); if (d.y > -0.05) return; const t = ((this.step === 'tuck' || this.step === 'shape' ? 0.012 : 0.008) - o.y) / d.y, x = clamp(o.x + d.x * t, -0.2, 0.2), z = clamp(o.z + d.z * t, -0.14, 0.16); if (dt > 0) { P.dx = x - P.x; P.dz = z - P.z; const k = Math.min(1, dt * 18); P.vx += (P.dx / dt - P.vx) * k; P.vz += (P.dz / dt - P.vz) * k; } P.x = x; P.z = z; }
  finish() { this.step = 'done'; const parts = grade(this.s), q = total(parts), r = this.deal.rolled(q); this.done = { q, parts, name: q > 0.9 ? 'You could frame it' : q > 0.7 ? 'Beautifully rolled' : q > 0.45 ? 'They’ll burn' : 'They look nervous', strain: `${r.n} night rolls`, size: `quality ${Math.round(r.q * 100)}%` }; this.g.audio.chime(); this.g.emit('roll'); }
  light() { const g = this.g; this.end(); g.sb.guns.equip('nightroll'); }
}
NightRoll.prototype.words = { ...RollTable.prototype.words, title: 'One bag, three rolls', prompt: 'Roll a bag of nightjar', go: 'Start rolling', again: 'Roll another bag', use: 'Smoke one', picks: [] };
