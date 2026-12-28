import * as THREE from 'three';
import { h, btn, keyName } from './dom.js';
import { ITEMS } from '../play/items.js';
import { SHELVES, PRICE } from '../story/story.js';
import { CHAPTERS } from '../story/chapters.js';
import { pictures } from './dock.js';
import { DOOR, ROOM, SPOT } from '../story/places.js';

const TONE = { Mirrow: '#c9a0ff', 'The Host': '#ff7fb0', Juno: '#6fe0d2', 'You, in the other coat': '#ffc629', You: '#f8f1fc' }, NTH = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], P = new THREE.Vector3();

/** Everything Story Mode puts on screen: the goal, the marker, what people say, the shop and the chapter titles. */
export class Tale {
  constructor(game, ui) { this.g = game; this.ui = ui; Object.assign(game.hooks, { tale: () => this.sync(), caption: (t, ms) => this.caption(t, ms), haze: (v) => { if (Math.abs(v - (this.hz || 0)) > 0.004 || (!v && this.hz)) { this.hz = v; const e = this.ui.x?.haze; if (e) e.style.opacity = (v * 0.62).toFixed(3); } } }); }
  get s() { return this.g.story; }
  /** The parts that live in the HUD. */
  hud() { this.goalEl = h('div', { class: 'goal', role: 'status' }); this.mark = h('div', { class: 'way', hidden: true }, h('i'), h('span')); this.shown = null; return [this.mark, this.goalEl]; }
  sync() {
    const s = this.s; if (!s) return; this.shown = null; this.el?.remove(); this.el = null; if (!s.on) { this.cardEl?.remove(); this.cardEl = null; return; }
    if (s.card) { if (!this.cardEl) { const c = s.card; this.cardEl = h('div', { class: 'card' + (c.end ? ' end' : ''), role: 'status' }, h('div', { class: 'title' }, c.title), h('p', {}, c.end ? 'The city is still open. So is the bag.' : `Chapter ${NTH[c.n - 1]}`)); this.ui.root.append(this.cardEl); } } else if (this.cardEl) { const e = this.cardEl; this.cardEl = null; e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }).onfinish = () => e.remove(); }
    if (s.shopping) this.el = this.shop(); else if (s.talk) this.el = this.speech(s.talk); if (this.el) { this.ui.root.append(this.el); this.el.querySelector('button')?.focus({ preventScroll: true }); }
  }
  speech(t) {
    const p = h('p', { 'aria-label': t.text }), done = (n) => { this.g.audio.click(1); t.done(n); }; let i = 0, tick = 0; const total = [...t.text], full = () => { clearInterval(tick); tick = 0; p.textContent = t.text; }, opts = t.choices ? h('div', { class: 'opts', onkeydown: (e) => this.ui.arrows(e) }, t.choices.map((c, n) => h('button', { onclick: (e) => { e.stopPropagation(); done(n); } }, h('kbd', {}, n + 1), c))) : h('button', { class: 'on', onclick: (e) => { e.stopPropagation(); tick ? full() : done(0); } }, 'Continue');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) p.textContent = t.text; else tick = setInterval(() => { if (!p.isConnected && i) { clearInterval(tick); return; } i += 2; p.textContent = total.slice(0, i).join(''); if (i >= total.length) full(); }, 26); this.pick = (n) => { if (t.choices && n < t.choices.length) done(n); }; this.skip = () => { if (tick) full(); else if (!t.choices) done(0); };
    return h('section', { class: 'talk' + (t.who === 'The Host' ? ' host' : ''), 'aria-label': t.who, onclick: () => { if (tick) full(); else if (!t.choices) done(0); } }, h('div', {}, h('b', { style: { color: TONE[t.who] || 'var(--text)' } }, t.who), p, opts));
  }
  shop() {
    const s = this.s, g = this.g, pic = pictures(g.renderer), cash = h('b', { class: 'cash' }, '$' + s.money), own = (id) => { const v = g.sb.guns.inv, n = v.have[id]; return !n ? `$${PRICE}` : ITEMS[id].cls === 'gun' ? `$${PRICE}, you have ${v.ammo[id] || 0} rounds` : `$${PRICE}, you have ${n}`; }, close = () => s.shopping?.done(); this.pick = null; this.skip = close;
    const note = h('p', { class: 'mute', 'aria-live': 'polite' }, '“Everything in the bag is five dollars.”'), cells = [], fresh = () => { cash.textContent = '$' + s.money; for (const [b, id] of cells) { b.lastChild.textContent = own(id); b.classList.toggle('dear', s.money < PRICE); } };
    const el = h('section', { class: 'bag shop pull', 'aria-label': 'Mirrow’s bag' }, h('header', {}, h('h2', {}, 'Mirrow’s bag'), cash, btn('Done', close, 'line')), note, SHELVES.map(([name, ids]) => [h('h3', {}, name), h('div', { class: 'items' }, ids.map((id) => { const b = h('button', { class: 'item', 'aria-label': `Buy ${ITEMS[id].name}`, onclick: () => { const r = s.buy(id); note.textContent = r ? `${ITEMS[id].name}. ${id === 'naloxone' ? '“Good. Always carry that one.”' : id === 'fent' ? '“Not alone. Not without the naloxone. I mean it.”' : '“Sold.”'}` : r === null ? '“You have one. It hasn’t run out.”' : '“You’re short. There’s always somebody with full pockets on a corner.”'; fresh(); } }, h('img', { src: pic[id], alt: '' }), h('b', {}, ITEMS[id].name), h('span', { class: 'mute small' }, own(id))); cells.push([b, id]); return b; }))])); fresh(); return el;
  }
  caption(t, ms = 4000) { this.cap?.remove(); const e = (this.cap = h('div', { class: 'line', role: 'status' }, t)); this.ui.root.append(e); e.animate([{ opacity: 0, letterSpacing: '.12em', filter: 'blur(6px)' }, { opacity: 1, letterSpacing: '.01em', filter: 'blur(0)', offset: 0.16 }, { opacity: 1, letterSpacing: '.01em', offset: 0.85 }, { opacity: 0, letterSpacing: '.05em', filter: 'blur(4px)' }], { duration: ms, easing: 'ease-out' }).onfinish = () => e.remove(); }
  key(code) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (n) this.pick?.(n[1] - 1); }
  tick() {
    const s = this.s, on = s?.on; if (!this.goalEl) return; this.goalEl.hidden = !on; if (!on) { this.mark.hidden = true; return; } const a = s.aim, text = a ? (typeof a.text === 'function' ? a.text() : a.text) : '', ticks = a?.ticks || [], clock = s.clock ? Math.ceil(s.clock.left) : null, key = [text, s.money, clock, ...ticks.map((t) => +t[1]())].join('|');
    if (key !== this.shown) { this.shown = key; this.goalEl.replaceChildren(...[h('b', { class: 'cash' }, '$' + s.money), clock !== null && h('strong', { class: clock < 25 ? 'late' : '' }, `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')}`), text && h('p', {}, text), ticks.length && h('ul', {}, ticks.map(([n, f]) => h('li', { class: f() ? 'done' : '' }, n)))].filter(Boolean)); }
    const g = this.g, m = this.mark, zone = (y) => (y > 400 ? 'between' : y > ROOF ? 'room' : null); let t = s.target; if (t && zone(t.y) !== g.home.at) t = g.home.at === 'room' ? OUT : g.home.at === null ? { x: DOOR.x, z: DOOR.z, y: 2.6 } : null; if (!t || g.mode === 'talk') { m.hidden = true; return; } const W = innerWidth, H = innerHeight, d = Math.hypot(t.x - g.focus.x, t.z - g.focus.z); P.set(t.x, t.y || 2.2, t.z).applyMatrix4(g.camera.matrixWorldInverse); const behind = P.z > -0.1; P.applyMatrix4(g.camera.projectionMatrix); let x = P.x, y = P.y; if (behind) { x = -x; y = -1; } const k = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.8, 1); x /= k; y /= k; if (behind && k <= 1) y = -0.8; m.hidden = d < 1.6; m.style.translate = `${((x * 0.5 + 0.5) * W).toFixed(1)}px ${((0.5 - y * 0.5) * H).toFixed(1)}px`; const n = `${Math.round(d)} m`; if (m.lastChild.textContent !== n) m.lastChild.textContent = n;
  }
  /** The Story page of the main menu. */
  page() {
    const g = this.g, S = g.saves.story, top = S?.top ?? -1, start = (fn) => { g.audio.start(); this.ui.stack = []; this.ui.fromPlay = false; fn(); }, fresh = async () => { if (S && !(await this.ui.confirm('Start the story again?', 'Your place in the story, your money and your bag start over. Finished chapters stay open.', 'Start over'))) return; start(() => this.s.begin(0)); };
    return ['Story', h('div', { class: 'story' }, h('div', { class: 'row' }, S ? btn(S.flags?.done ? 'Back to the city' : `Continue: ${CHAPTERS[Math.min(S.ch, CHAPTERS.length - 1)].title}`, () => start(() => this.s.resume())) : btn('Start the story', fresh), S && btn('Start over', fresh, 'line')), h('ol', {}, CHAPTERS.map((C, i) => { const open = i <= Math.max(0, top); return h('li', {}, h('button', { disabled: !open, onclick: () => start(() => this.s.begin(i)), 'aria-label': `Play chapter ${i + 1}, ${C.title}` }, h('b', {}, open ? C.title : 'Locked'), h('span', {}, open ? C.about : i <= Math.max(0, top) + 1 ? `Finish “${CHAPTERS[i - 1].title}” first` : 'Further in'))); })))];
  }
}
const ROOF = 250, OUT = { x: ROOM.x + SPOT.enter[0] - 0.6, z: ROOM.z + SPOT.enter[2], y: ROOM.y + 1.5 };
