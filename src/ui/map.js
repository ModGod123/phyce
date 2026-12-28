import { h } from './dom.js';
import { roadLines, HALF, PARK, hasRoad } from '../world/city.js';
import { GANGS } from '../play/gangs.js';
const SPAN = 105; // metres from the middle to the edge

/** A small round map that turns with you: streets, turf, police, wizards and the place they last saw you. */
export class Radar {
  constructor(game) { this.g = game; this.cv = h('canvas', { width: 300, height: 300 }); this.label = h('span'); this.el = h('div', { class: 'radar', role: 'img', 'aria-label': 'Map' }, this.cv, this.label); }
  draw() {
    const g = this.g, x = this.cv.getContext('2d'), W = 300, k = W / 2 / SPAN, f = g.focus, yaw = g.car ? g.car.yaw + (g.carView === 'chase' ? g.look.yaw : g.look.yaw) : g.yaw, c = Math.cos(yaw), s = Math.sin(yaw), P = g.sb.police, to = (px, pz) => { const a = px - f.x, b = pz - f.z; return [W / 2 + (a * c - b * s) * k, W / 2 + (a * s + b * c) * k]; };
    x.save(); x.clearRect(0, 0, W, W); x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 3, 0, 6.3); x.clip(); x.fillStyle = '#e6e9e1'; x.fillRect(0, 0, W, W); const poly = (pts, fill) => { x.beginPath(); pts.forEach((p, i) => { const q = to(...p); i ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); x.fillStyle = fill; x.fill(); }, line = (a, b, w, col) => { x.beginPath(); x.moveTo(...to(...a)); x.lineTo(...to(...b)); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
    poly([[PARK.x0, PARK.z0], [PARK.x1, PARK.z0], [PARK.x1, PARK.z1], [PARK.x0, PARK.z1]], '#bcd3b4'); if (g.sb.cfg.gangs) for (const G of GANGS) { const [a, b] = G.at; poly([[a - 40, b - 40], [a + 40, b - 40], [a + 40, b + 40], [a - 40, b + 40]], G.color + '66'); }
    for (const w of [[19 * k, '#59615d'], [16 * k, '#ffffff']]) for (const l of roadLines) { if (Math.abs(l - f.x) < SPAN * 1.5) for (const a of roadLines.slice(0, 9)) if (Math.abs(a + 50 - f.z) < SPAN * 2 && hasRoad('z', l, a)) line([l, a], [l, a + 100], ...w); if (Math.abs(l - f.z) < SPAN * 1.5) for (const a of roadLines.slice(0, 9)) if (Math.abs(a + 50 - f.x) < SPAN * 2 && hasRoad('x', l, a)) line([a, l], [a + 100, l], ...w); } void HALF;
    if (P.searching) { const q = to(P.known.x, P.known.z); x.beginPath(); x.arc(...q, 46 * k, 0, 6.3); x.fillStyle = 'rgb(29 77 255 / .2)'; x.fill(); }
    const dot = (px, pz, r, col, ring) => { let q = to(px, pz); const a = q[0] - W / 2, b = q[1] - W / 2, d = Math.hypot(a, b), m = W / 2 - 12; if (d > m) { if (!ring) return; q = [W / 2 + (a / d) * m, W / 2 + (b / d) * m]; } x.beginPath(); x.arc(...q, r, 0, 6.3); x.fillStyle = col; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); };
    const blink = Math.floor(performance.now() / 260) % 2 ? '#cf1f2e' : '#1d4dff'; for (const p of g.sb.combat.list) if (p.hp > 0 && !p.gone) dot(p.pos.x, p.pos.z, 5, p.mind.team === 'police' ? blink : p.mind.mad ? '#cf1f2e' : p.gang?.d.color || '#14181a'); for (const e of g.fleet.cars) if (e.mode === 'cop' || (e.siren && e !== g.car)) dot(e.pos.x, e.pos.z, 7, blink, P.stars > 0); if (P.heli) dot(P.heli.pos.x, P.heli.pos.z, 9, blink, true); for (const w of g.people.wizards) { dot(w.pos.x, w.pos.z, 5, '#8a4fd0'); }
    x.translate(W / 2, W / 2); if (g.car) x.rotate(-(g.car.yaw - yaw)); x.beginPath(); x.moveTo(0, -14); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.fillStyle = '#0a7f50'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); x.restore(); const t = g.sb.gangs.turf(f), n = t ? `${t.d.name} turf` : g.placeName(); if (this.label.textContent !== n) this.label.textContent = n;
  }
}
/** Five stars. They blink while the police are searching. */
export const starRow = () => h('div', { class: 'stars', role: 'img', 'aria-label': 'Wanted level', hidden: true }, Array.from({ length: 5 }, () => h('i')));
