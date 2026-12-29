import * as THREE from 'three';
import { RollTable, band, grade, total } from '../play/roll.js';
import { Bench } from './table.js';
import { SPOTS } from './den.js';
import { leaf, plant, tips } from './plants.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
const mean = (w, g) => { let a = 0, b = 0; for (const k in w) { a += w[k] * g[k]; b += w[k]; } return a / b; };
const CUT = { part: 'Part the leaves', snip: 'Cut the heads', tie: 'Tie the bundle' }, SIZE = 0.86, UP = 0.72, OUT = 0.24, KNOT = V(-0.21, 0.02, 0.13);
/** Heads breathe open and shut: 1 is wide open. Each keeps its own time. */
export const openness = (t, i) => sm(0.5 + 0.72 * Math.sin(t * (1.15 + (i % 3) * 0.14) + i * 1.9));
export const gradeCut = (s) => ({ part: clamp(1 - s.rips * 0.25, 0, 1), snip: s.cuts.length ? s.cuts.reduce((a, b) => a + b, 0) / s.cuts.length : 0, clean: clamp(1 - s.slips * 0.14, 0, 1), tie: band(s.turns, 2.4, 4.2, 1.8) });

/** Cutting a plant, standing in front of it. The same bench rules as trimming, turned upright: local y points at you and z points down. */
export class CutTable extends Bench {
  constructor(g, deal) { super(g, deal, SPOTS.pots[0].clone()); this.root.rotation.set(Math.PI / 2, 0, 0); this.pot = 0; }
  get words() { return { title: 'Ready to cut', prompt: 'Cut it', go: 'Pick up the scissors', again: this.short() ? 'Leave them to dry' : 'Cut the next one', steps: CUT, picks: [], parts: { part: 'Parting', snip: 'Timing', clean: 'Clean cuts', tie: 'Tying' }, advice: { part: 'Draw each leaf aside slowly, or it tears off.', snip: 'Wait until a head is wide open and brightest. Cut then.', clean: 'Click right on the pale throat. Anything else is leaf you’ll miss.', tie: 'Three turns of string. More only bruises it.' } }; }
  short() { return this.deal.st?.pots.some((p) => p.crop && p.g >= 1) ? null : 'Nothing is ready to cut yet'; }
  prompt() { return null; }
  /** Stands you at pot i. */
  at_(i) { this.pot = i; const p = SPOTS.pots[i], old = this.deal.st.pots[i].crop === 'old'; this.up = old ? 1.02 : UP; this.at.set(p.x, p.y + this.up, p.z + OUT); this.root.position.copy(this.at); this.old = old; }
  open(i) { this.at_(i); this.begin(); }
  fresh() { if (this.step === 'done') { if (this.short()) { this.end(); return; } this.at_(this.deal.st.pots.findIndex((p) => p.crop && p.g >= 1)); } super.fresh(); }
  blank() {
    this.s = { rips: 0, cuts: [], slips: 0, turns: 0 }; this.snipT = 0; this.spin = 0; this.gone = []; this.flying = []; const d = this.deal?.st?.pots?.[this.pot], old = d?.crop === 'old';
    this.heads = d ? tips(this.pot + 2, old).map((c, i) => ({ i, x: c[0] * SIZE, y: c[2] * SIZE - OUT, z: (this.up ?? UP) - c[1] * SIZE, cut: false, k: 0 })) : [];
    this.veil = Array.from({ length: 4 }, (_, i) => ({ i, side: i % 2 ? 1 : -1, z: -0.14 + Math.floor(i / 2) * 0.15 + (i % 2) * 0.04, k: 0, gone: false }));
  }
  furnish() {
    const steel = { color: '#b4babc', metal: 0.45, rough: 0.28 }; for (let i = 0; i < 4; i++) this.mesh('veil' + i, (G) => { const s = i % 2 ? 1 : -1; leaf(G, [0, 0, 0], s > 0 ? Math.PI : 0, 0.22, 0.235, 0.085, 0.35, i % 3 ? '#17382e' : '#1f4a3a', '#6fe0b0', 0.12); });
    for (const [n, s] of [['bladeA', 1], ['bladeB', -1]]) this.mesh(n, (G) => { G.tb(steel, [0, 0, 0], [0, s * 0.001, -0.075], 0.0046, 0.0012, 7); G.tb(steel, [0, 0, 0], [s * 0.012, 0, 0.05], 0.0042, 0.0038, 7); for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU, b = ((k + 1) / 14) * TAU; G.tb({ color: '#1b1e21', rough: 0.4 }, [s * 0.019 + Math.cos(a) * 0.014, 0, 0.068 + Math.sin(a) * 0.02], [s * 0.019 + Math.cos(b) * 0.014, 0, 0.068 + Math.sin(b) * 0.02], 0.0036, 0.0036, 6); } G.tb({ color: '#c9a040', metal: 0.6, rough: 0.3 }, [0, -0.004, 0], [0, 0.005, 0], 0.0042, 0.0042, 10); });
    this.mesh('head', (G) => { for (let q = 0; q < 7; q++) { const b = (q / 7) * TAU, l = 0.03; G.tb({ color: '#d8ffe9', glow: 0.7, rough: 0.4 }, [0, 0, 0], [Math.cos(b) * l, l * 0.7, Math.sin(b) * l], 0.0035, 0.0085, 6); } G.set({ color: '#8affc8', glow: 1.6 }).sphere(0, 0.008, 0, 0.009, 9); G.tb({ color: '#35503a' }, [0, 0, 0], [0, -0.05, 0], 0.0036, 0.0028, 6); }); for (let i = 0; i < 9; i++) { const m = (this.m['h' + i] = this.m.head.clone()); this.root.add(m); } this.m.head.visible = false;
    this.mesh('string', (G) => G.set({ color: '#c9b48a' }).sphere(0, 0, 0, 0.0005, 4));
  }
  /** Redraws the real plant without the heads already taken. */
  prune() { const m = this.deal.pots[this.pot]; if (!m) return; m.userData.key = 'cutting'; m.geometry.dispose(); m.geometry = plant(1, this.pot + 2, this.old, 0, this.gone).build(); }
  touch() {
    const P = this.p, a = this.g.audio; if (this.step === 'part') { let b = null, bd = 0.09; for (const l of this.veil) if (!l.gone) { const d = Math.hypot(P.x - l.side * -0.06, P.z - l.z); if (d < bd) { bd = d; b = l; } } if (b) { this.held = b; b.x0 = P.x; b.k0 = b.k; } }
    else if (this.step === 'snip') { this.snipT = 1; a.hit('steps', 5200, 3, 0.04, 0.5); let b = null, bd = 0.034; for (const h of this.heads) if (!h.cut) { const d = Math.hypot(P.x - h.x, P.z - h.z); if (d < bd) { bd = d; b = h; } } if (!b) { this.s.slips++; this.g.emit('rollTick', 'That was only leaf.'); return; } const q = openness(this.t, b.i); b.cut = true; b.fly = 0; this.s.cuts.push(q); this.gone.push(b.i); this.prune(); this.dust(V(b.x, b.y, b.z), 4, 0.4, 0.5); this.g.emit('rollTick', q > 0.88 ? 'Wide open. Perfect.' : q > 0.55 ? 'Nearly open.' : 'It was still shut.'); if (q > 0.88) a.chime(); if (this.heads.every((h) => h.cut)) setTimeout(() => this.on && this.step === 'snip' && this.next(), 800); }
    else this.lastA = null;
  }
  let() { this.held = null; }
  work(dt) {
    const P = this.p; this.snipT = Math.max(0, this.snipT - dt * 6);
    if (this.step === 'part') { const l = this.held; if (l && P.down) { l.k = clamp(l.k0 + ((P.x - l.x0) * -l.side) / -0.11, 0, 1.05); this.sound(2300, 0.12, 0.12); if (l.k >= 1) { l.gone = true; this.held = null; if (Math.abs(P.vx) > 1.5) { this.s.rips++; this.g.emit('rollTick', 'It tore. Slower.'); this.g.audio.hit('steps', 700, 0.8, 0.12, 0.8); } if (this.veil.every((v) => v.gone)) setTimeout(() => this.on && this.step === 'part' && this.next(), 450); } } }
    else if (this.step === 'tie') { const d = this.circle(KNOT, 0.13); if (d) { this.spin += Math.abs(d); this.s.turns = this.spin / TAU; this.sound(1700, 0.16, 0.1); } }
  }
  finish() { this.step = 'done'; const parts = gradeCut(this.s), q = mean({ part: 0.6, snip: 1.8, clean: 1, tie: 0.8 }, parts), r = this.deal.harvest(this.pot, q); this.done = { q, parts, name: q > 0.9 ? 'Not a leaf wasted' : q > 0.7 ? 'A good clean cut' : q > 0.45 ? 'It’ll dry' : 'A bit of a massacre', strain: `${r.n} leaves on the line`, size: `quality ${Math.round(r.q * 100)}%` }; this.g.audio.chime(); this.g.emit('roll'); }
  view() { return this.glide({ part: [[0.02, 0.66, 0.05], [0, 0, -0.06]], snip: [[0.02, 0.54, 0.02], [0, 0, -0.08]], tie: [[-0.12, 0.5, 0.16], [-0.17, 0, 0.1]] }[this.step] || [[0, 0.78, 0.1], [0, 0, -0.02]]); }
  glide(W) { const v = (this.cam ||= [V(...W[0]), V(...W[1])]), k = this.camK < 0.05 ? 1 : 0.07; v[0].lerp(V(...W[0]), k); v[1].lerp(V(...W[1]), k); return [v[0].clone(), v[1].clone()]; }
  draw(dt) {
    const m = this.m, st = this.step, P = this.p, on = this.on; this.root.visible = on; if (!on) return; for (const l of this.veil) { const e = m['veil' + l.i], h = this.held === l; e.visible = st === 'pick' || st === 'part'; if (!e.visible) { e.visible = st !== 'done'; } e.position.set(l.side * 0.05, -0.02 + 0.03 * sm(l.k), l.z); e.rotation.set(0.12 * Math.sin(this.t * 0.9 + l.i) * (h ? 0.2 : 1) * 0.3, l.side * (0.25 + 2.35 * sm(l.k)), 0); }
    this.heads.forEach((h) => { const e = m['h' + h.i]; if (!e) return; const o = openness(this.t, h.i); if (h.cut) { h.k = Math.min(1, h.k + dt * 1.9); const k = sm(h.k), a = h.i * 1.3; e.visible = true; e.position.set(lerp(h.x, KNOT.x + Math.cos(a) * 0.018, k), h.y * (1 - k) + 0.03 * k + Math.sin(k * Math.PI) * 0.09, lerp(h.z, KNOT.z - 0.055 + Math.sin(a) * 0.012, k)); e.rotation.set(-1.3 * k + 0.2 * Math.cos(a), 0, 0.35 * Math.cos(a) * k); e.scale.setScalar(0.9 + 0.4 * k); } else { e.visible = st === 'snip'; const near = Math.hypot(P.x - h.x, P.z - h.z) < 0.034; e.position.set(h.x, h.y + 0.012, h.z); e.rotation.set(-1.57 + 0.5, 0, 0); e.scale.setScalar((0.35 + 0.85 * o) * (near ? 1.18 : 1)); } });
    for (let i = this.heads.length; i < 9; i++) m['h' + i].visible = false; const cut = st === 'snip', sn = cut ? 0.34 * (1 - this.snipT) + 0.02 : 0.1; for (const [n, s] of [['bladeA', 1], ['bladeB', -1]]) { const e = m[n]; e.visible = cut || st === 'part' || st === 'pick'; if (cut) { e.position.set(P.x + 0.012, 0.03, P.z + 0.06); e.rotation.set(-0.35, 0.25 + s * sn, 0); } else { e.position.set(0.25, 0.02, 0.2); e.rotation.set(0, 0.5 + s * 0.06, 0); } }
    const key = Math.floor(this.spin * 3); if (st === 'tie' || st === 'done') { if (key !== this.strKey) { this.strKey = key; this.mesh('string', (G) => { let p = null; const N = Math.min(120, Math.floor(this.spin * 4)); for (let k = 0; k <= N; k++) { const a = k / 4, q = [Math.cos(a) * 0.0195, 0.03 + Math.sin(a) * 0.0195, -0.004 + 0.0022 * Math.sin(k * 0.19)]; if (p) G.tb({ color: '#c9b48a', rough: 1 }, p, q, 0.0013, 0.0013, 5); p = q; } if (!p) G.set({ color: '#c9b48a' }).sphere(0, 0.03, 0, 0.0005, 4); }); } m.string.visible = true; m.string.position.copy(KNOT).setY(0); } else m.string.visible = false;
  }
  grip() { const P = this.p, st = this.step, R = V(P.x, P.down ? 0.012 : 0.035, P.z), L2 = KNOT.clone().add(V(0.005, 0.02, 0.055)); if (st === 'part') return [R, 'pinch', V(-0.2, 0.03, 0.24), 'cup']; if (st === 'snip') return [V(P.x + 0.03, 0.036, P.z + 0.13), 'wrap', L2, 'pinch']; if (st === 'tie') return [R, 'pinch', L2, 'pinch']; return [V(0.17, 0.05, 0.26), 'cup', V(-0.17, 0.05, 0.26), 'cup']; }
  tell() { const s = this.s; return { part: { text: 'Take each big leaf and draw it aside, out of the way.', p: this.veil.filter((l) => l.gone).length / 4 }, snip: { text: 'The heads open and close. Click one when it is widest and brightest.', p: this.heads.filter((h) => h.cut).length / (this.heads.length || 1) }, tie: { text: 'Hold and circle the stems to wind the string. Three turns.', g: { v: clamp(s.turns / 6, 0, 1), lo: 2.4 / 6, hi: 4.2 / 6, say: s.turns < 2.4 ? 'Loose' : s.turns > 4.2 ? 'Too tight' : 'Snug' }, next: s.turns > 1 && 'Hang it up' } }[this.step]; }
}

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
