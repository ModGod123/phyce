import { h, slider, toggle, seg } from './dom.js';
import { HACK_RANGES, hackDefaults } from '../play/hacks.js';
const pct = (v) => Math.round(v * 100) + '%';
/** The hack menu: a small window over the running city. Everything it switches lives in play/hacks.js. */
export class HackMenu {
  constructor(game, ui) { this.g = game; this.ui = ui; }
  mount() { this.el = h('aside', { class: 'hack', 'aria-label': 'Hack menu' }); this.render(); return this.el; }
  unmount() { this.el?.remove(); this.el = null; }
  render() {
    if (!this.el) return; const S = this.g.sb, H = S.hacks.on, D = S.dev, y = this.el.querySelector('.body')?.scrollTop || 0, T = (k, n, note, again) => toggle(n, H[k], (v) => { H[k] = v; if (again) this.render(); }, note), R = (k, n, fmt, step = 0.01) => slider(n, H[k], HACK_RANGES[k], (v) => { H[k] = v; }, { fmt, step }), P = (k, L) => seg(k, H[k], L, (v) => { H[k] = v; });
    const box = (k, n, note, body) => h('section', { class: H[k] ? 'on' : '' }, h('header', {}, toggle(n, H[k], (v) => { H[k] = v; this.render(); }, note)), H[k] && h('div', {}, body));
    this.el.replaceChildren(h('header', {}, h('h2', {}, 'Hacks'), h('button', { class: 'mini', onclick: () => { S.hacks.on = hackDefaults(); D.fly = false; S.apply(); this.render(); } }, 'All off'), h('button', { class: 'mini', onclick: () => this.g.setMode('play') }, 'Close')), h('div', { class: 'body' },
      box('esp', 'ESP', 'See everyone through walls', [T('boxes', 'Boxes'), T('bones', 'Skeletons'), T('names', 'Names and distance'), T('health', 'Health bars'), T('lines', 'Tracker lines'), T('cars', 'Vehicles'), T('items', 'Dropped items'), R('range', 'Range', (v) => Math.round(v) + ' m', 5)]),
      box('aim', 'Aimbot', 'Pulls your aim onto the nearest target', [P('aimWhen', [['aim', 'While aiming'], ['fire', 'While firing'], ['always', 'Always']]), P('part', [['head', 'Head'], ['chest', 'Chest'], ['legs', 'Legs']]), R('cone', 'Search circle', (v) => Math.round(v) + '°', 1), R('smooth', 'Strength', pct), T('sight', 'Only if visible'), T('circle', 'Show the circle')]),
      box('silent', 'Magic bullets', 'Shots bend to the nearest target. Your view never moves', [P('part', [['head', 'Head'], ['chest', 'Chest'], ['legs', 'Legs']]), R('cone', 'Search circle', (v) => Math.round(v) + '°', 1), T('sight', 'Only if visible')]),
      box('aura', 'Kill aura', 'Anyone who comes close goes flying', [R('reach', 'Reach', (v) => Math.round(v) + ' m', 1)]),
      box('trigger', 'Triggerbot', 'Fires by itself when someone is under the crosshair', [R('delay', 'Reaction time', (v) => Math.round(v * 1000) + ' ms')]),
      (H.aim || H.trigger || H.silent || H.aura) && h('section', {}, h('p', { class: 'cap2' }, 'Who counts as a target'), P('who', [['all', 'Everyone'], ['foes', 'Gangs, police and attackers']])),
      h('section', {}, h('p', { class: 'cap2' }, 'World'), T('places', 'Show shops, dealers and home', 'Labels through walls'), T('radar', 'Everyone on the radar'), toggle('Freeze people', D.freezePeople, (v) => { D.freezePeople = v; S.apply(); }), toggle('Freeze traffic', D.freezeTraffic, (v) => { D.freezeTraffic = v; S.apply(); }), toggle('Never wanted', D.neverWanted, (v) => { D.neverWanted = v; S.apply(); }), T('drip', 'Money drip', '$25 a second, for as long as it’s on'), T('loot', 'Loot magnet', 'Dropped weapons and items come to you'), slider('Speed of time', D.time, [0.1, 2], (v) => { D.time = v; }, { fmt: (v) => '×' + v.toFixed(2), step: 0.05 })),
      h('section', {}, h('p', { class: 'cap2' }, 'You'), T('blink', 'Blink', 'Middle mouse button takes you to the crosshair'), T('hop', 'Bunny hop', 'Hold jump to keep hopping. Every hop is faster, and you steer in the air', true), H.hop && R('hopTop', 'Top hop speed', (v) => Math.round(v * 3.6) + ' km/h', 1), T('spin', 'Spinbot', 'For the third-person camera. Achieves nothing'), slider('Running speed', D.speed, [0.5, 8], (v) => { D.speed = v; }, { fmt: (v) => '×' + v.toFixed(1), step: 0.1 }), slider('Jump height', D.jump, [0.5, 8], (v) => { D.jump = v; }, { fmt: (v) => '×' + v.toFixed(1), step: 0.1 }), toggle('Fly', D.fly, (v) => { D.fly = v; S.apply(); }, 'Through walls. Jump goes up, walk slowly goes down, sprint is faster'), T('noRecoil', 'No recoil'), T('noSpread', 'No bullet spread'), toggle('Can’t be hurt', D.god, (v) => { D.god = v; }), toggle('Endless ammo, no reloading', D.ammo && D.noReload, (v) => { D.ammo = D.noReload = v; }))));
    this.el.querySelector('.body').scrollTop = y;
  }
}
/** The see-through drawing over the picture. */
export class Overlay {
  constructor(game) { this.g = game; this.el = h('canvas', { class: 'esp', 'aria-hidden': 'true' }); this.dirty = false; }
  draw() { const H = this.g.sb.hacks, on = H.on.esp || this.g.sb.body.feel.sight > 0.4 || H.on.places || (H.on.aim && H.on.circle); if (!on && !this.dirty) return; this.dirty = on; const w = innerWidth, k = innerHeight, d = Math.min(2, devicePixelRatio || 1); if (this.el.width !== Math.round(w * d) || this.el.height !== Math.round(k * d)) { this.el.width = Math.round(w * d); this.el.height = Math.round(k * d); } const x = this.el.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); if (!on || this.g.sb.tumble.on) x.clearRect(0, 0, w, k); else H.draw(x, w, k); }
}
