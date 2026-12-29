import { h } from './dom.js';
import { roadLines, HALF, PARK, hasRoad } from '../world/city.js';
import { GANGS } from '../play/gangs.js';
const SPAN = 105; // metres from the middle to the edge

/** A small round map that turns with you: streets, turf, police, wizards and the place they last saw you. */
export class Radar {
  constructor(game) { this.g = game; this.cv = h('canvas', { width: 300, height: 300 }); this.label = h('span'); this.el = h('div', { class: 'radar', role: 'img', 'aria-label': 'Map' }, this.cv, this.label); }
  draw() {
    if (this.g.forest.on) return;
    const g = this.g, x = this.cv.getContext('2d'), W = 300, k = W / 2 / SPAN, f = g.focus, yaw = g.car ? g.car.yaw + (g.carView === 'chase' ? g.look.yaw : g.look.yaw) : g.yaw, c = Math.cos(yaw), s = Math.sin(yaw), P = g.sb.police, to = (px, pz) => { const a = px - f.x, b = pz - f.z; return [W / 2 + (a * c - b * s) * k, W / 2 + (a * s + b * c) * k]; };
    x.save(); x.clearRect(0, 0, W, W); x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 3, 0, 6.3); x.clip(); x.fillStyle = '#2a1b36'; x.fillRect(0, 0, W, W); const poly = (pts, fill) => { x.beginPath(); pts.forEach((p, i) => { const q = to(...p); i ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); x.fillStyle = fill; x.fill(); }, line = (a, b, w, col) => { x.beginPath(); x.moveTo(...to(...a)); x.lineTo(...to(...b)); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
    poly([[PARK.x0, PARK.z0], [PARK.x1, PARK.z0], [PARK.x1, PARK.z1], [PARK.x0, PARK.z1]], '#2f5a44'); if (g.sb.cfg.gangs) for (const G of GANGS) { const [a, b] = G.at; poly([[a - 40, b - 40], [a + 40, b - 40], [a + 40, b + 40], [a - 40, b + 40]], G.color + 'aa'); }
    for (const w of [[17 * k, '#8d7aa0']]) for (const l of roadLines) { if (Math.abs(l - f.x) < SPAN * 1.5) for (const a of roadLines.slice(0, 9)) if (Math.abs(a + 50 - f.z) < SPAN * 2 && hasRoad('z', l, a)) line([l, a], [l, a + 100], ...w); if (Math.abs(l - f.z) < SPAN * 1.5) for (const a of roadLines.slice(0, 9)) if (Math.abs(a + 50 - f.x) < SPAN * 2 && hasRoad('x', l, a)) line([a, l], [a + 100, l], ...w); } void HALF;
    if (P.searching) { const q = to(P.known.x, P.known.z); x.beginPath(); x.arc(...q, 46 * k, 0, 6.3); x.fillStyle = 'rgb(80 130 255 / .35)'; x.fill(); }
    const dot = (px, pz, r, col, ring) => { let q = to(px, pz); const a = q[0] - W / 2, b = q[1] - W / 2, d = Math.hypot(a, b), m = W / 2 - 12; if (d > m) { if (!ring) return; q = [W / 2 + (a / d) * m, W / 2 + (b / d) * m]; } x.beginPath(); x.arc(...q, r, 0, 6.3); x.fillStyle = col; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); };
    const blink = Math.floor(performance.now() / 260) % 2 ? '#cf1f2e' : '#1d4dff'; for (const p of g.sb.combat.list) if (p.hp > 0 && !p.gone) dot(p.pos.x, p.pos.z, 5, p.mind.team === 'police' ? blink : p.mind.mad ? '#cf1f2e' : p.gang?.d.color || '#130a1a'); for (const e of g.fleet.cars) if (e.mode === 'cop' || (e.siren && e !== g.car)) dot(e.pos.x, e.pos.z, 7, blink, P.stars > 0); if (P.heli) dot(P.heli.pos.x, P.heli.pos.z, 9, blink, true); for (const w of g.people.wizards) if (w.show) { dot(w.pos.x, w.pos.z, 5, '#c58bff'); }
    if (g.story.target) dot(g.story.target.x, g.story.target.z, 9, '#ffc629', true);
    x.translate(W / 2, W / 2); if (g.car) x.rotate(-(g.car.yaw - yaw)); x.beginPath(); x.moveTo(0, -14); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.fillStyle = '#ffc629'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#130a1a'; x.stroke(); x.restore(); const t = g.home.at ? null : g.sb.gangs.turf(f), n = t ? `${t.d.name} turf` : g.placeName(); if (this.label.textContent !== n) this.label.textContent = n;
  }
}
/** The whole city from above, north up, for the pause menu. */
export function cityMap(g) {
  const N = 760, R = 478, k = N / 2 / R, cv = h('canvas', { width: N, height: N, role: 'img', 'aria-label': 'City map' }), x = cv.getContext('2d'), f = g.focus, X = (v) => N / 2 + v * k, box = (a, b, c, d, col) => { x.fillStyle = col; x.fillRect(X(a), X(b), (c - a) * k, (d - b) * k); }, font = (px, w = 700) => { x.font = `${w} ${px}px "Archivo Variable", sans-serif`; }; x.fillStyle = '#4a3a59'; x.fillRect(0, 0, N, N);
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) box(i * 100 - 41, j * 100 - 41, i * 100 + 41, j * 100 + 41, '#241630'); box(PARK.x0, PARK.z0, PARK.x1, PARK.z1, '#2f6b4c'); if (g.sb.cfg.gangs) for (const G of GANGS) box(G.at[0] - 41, G.at[1] - 41, G.at[0] + 41, G.at[1] + 41, G.color);
  x.textAlign = 'center'; x.textBaseline = 'middle'; font(15); x.fillStyle = '#f8f1fc'; for (const [t, o] of [['Central', -9], ['park', 9]]) x.fillText(t, X(0), X((PARK.z0 + PARK.z1) / 2) + o); if (g.sb.cfg.gangs) for (const G of GANGS) { const w = G.name.split(' '); w.forEach((t, i) => x.fillText(t, X(G.at[0]), X(G.at[1]) + (i - (w.length - 1) / 2) * 17)); }
  const dot = (p, r, col) => { x.beginPath(); x.arc(X(p.x), X(p.z), r, 0, 6.3); x.fillStyle = col; x.fill(); x.lineWidth = 2; x.strokeStyle = '#130a1a'; x.stroke(); }; for (const c of g.fleet.cars) if (c.mode === 'cop') dot(c.pos, 6, '#6fa0ff'); for (const w of g.people.wizards) if (w.show) dot(w.pos, 7, '#c58bff'); if (g.story.target) dot(g.story.target, 9, '#ffc629');
  x.save(); x.translate(X(f.x), X(f.z)); x.rotate(-(g.car ? g.car.yaw : g.yaw)); x.beginPath(); x.moveTo(0, -17); x.lineTo(12, 13); x.lineTo(0, 6); x.lineTo(-12, 13); x.closePath(); x.fillStyle = '#ffc629'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#130a1a'; x.stroke(); x.restore();
  font(14, 620); x.textAlign = 'left'; let lx = 18; for (const [c, t] of [['#ffc629', 'You'], ['#c58bff', 'Wizards'], ['#6fa0ff', 'Police']]) { x.beginPath(); x.arc(lx, N - 20, 6, 0, 6.3); x.fillStyle = c; x.fill(); x.fillStyle = '#f8f1fc'; x.fillText(t, lx + 13, N - 19); lx += 36 + x.measureText(t).width; } return cv;
}
/** Five stars. They blink while the police are searching. */
export const starRow = () => h('div', { class: 'stars', role: 'img', 'aria-label': 'Wanted level', hidden: true }, Array.from({ length: 5 }, () => h('i')));
