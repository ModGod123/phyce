import { h, slider, sw, toggle, select, seg, btn } from './dom.js';
import { drawLens } from './lens.js';
import { EFFECTS, CATEGORIES, RANGES, STYLES, BLENDS } from '../trip/effects.js';
import { PALETTES } from '../trip/palettes.js';
import { BUILTIN } from '../trip/presets.js';
import { WEATHERS, SKIES } from '../world/sky.js';

const pct = (v) => Math.round(v * 100) + '%', times = (v) => '×' + v.toFixed(2);
const grad = (p, e) => `linear-gradient(90deg, ${(p.stops || [e.colorA, e.colorB, e.colorA]).join(', ')})`;

export function lensGrid(game, ui, { note = false } = {}) {
  const T = game.trip, box = h('div', { class: 'lenses' });
  for (const p of [...BUILTIN, ...game.profiles]) { const eff = p.id === 'custom' ? game.customPreset().effects : p.effects; box.append(h('button', { class: 'lens', 'aria-pressed': String(T.presetId === p.id && !T.sober), title: p.about, onclick: () => { game.audio.click(1); T.loadPreset(p.id === 'custom' ? game.customPreset() : p); } }, drawLens(h('canvas'), eff), h('b', {}, p.name), note && p.about && h('span', {}, p.about))); } return box;
}

/** The hallucination editor. It docks to the side so every change shows on the live world. */
export class Panel {
  constructor(game, ui) { this.g = game; this.ui = ui; this.tab = 'effects'; this.cat = 'geometry'; this.open = null; this.find = ''; }
  mount() { this.el = h('aside', { class: 'panel', 'aria-label': 'Hallucination editor' }); this.render(); this.off = this.g.trip.onChange((w) => { if (w === 'param') this.head(); else if (w === 'dose') this.dose?.sync(this.g.trip.dose); else this.render(); }); return this.el; }
  unmount() { this.off?.(); this.el?.remove(); this.el = null; }
  tick() { this.meter?.style.setProperty('--p', this.g.trip.level.toFixed(3)); }
  head() { const T = this.g.trip; if (!this.title) return; this.title.textContent = T.sober ? 'Normal vision' : T.presetName + (T.edited ? ' (edited)' : ''); this.sober.textContent = T.sober ? 'Bring it back' : 'Normal vision'; this.counts?.(); }
  render() {
    const g = this.g, T = g.trip, scroll = this.bodyEl?.scrollTop || 0; this.title = h('h2'); this.sober = btn('', () => (T.sober ? T.resume() : T.normalVision())); this.meter = h('div', { class: 'meter', role: 'img', 'aria-label': 'Hallucination strength' });
    const head = h('header', {}, h('div', { class: 'top' }, this.title, h('button', { class: 'mini', onclick: () => this.ui.closePanel() }, 'Close')), this.meter, (this.dose = slider('Strength', T.dose, [0, 1.5], (v) => { T.dose = v; }, { fmt: pct })), h('div', { class: 'row', style: 'margin-top:.5rem' }, this.sober, btn('Randomize', () => T.randomize(), 'line'), btn('Save as…', () => this.saveAs(), 'line')));
    const tabs = h('div', { class: 'seg', role: 'tablist' }, [['effects', 'Effects'], ['lenses', 'Presets'], ['world', 'World']].map(([id, n]) => h('button', { role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => { this.tab = id; this.bodyEl.scrollTop = 0; this.render(); } }, n)));
    this.counts = null; const same = this.shown === this.tab + this.cat; this.shown = this.tab + this.cat; this.bodyEl = h('div', { class: 'body' }, this.tab === 'effects' ? this.effects() : this.tab === 'lenses' ? this.lenses() : this.world()); this.el.replaceChildren(head, tabs, this.bodyEl); this.head(); if (same) this.bodyEl.scrollTop = scroll;
  }
  async saveAs() { const n = await this.ui.ask('Name this preset', this.g.trip.presetName === 'Clear sight' ? 'My mix' : this.g.trip.presetName + ' mix'); if (n) { await this.g.saveProfile(n); this.ui.toast(`Saved “${n}”`); } }

  effects() {
    const T = this.g.trip, box = h('div'), list = h('div'), cats = h('div', { class: 'cats' }); const all = [{ id: 'on', name: 'Active' }, ...CATEGORIES];
    this.counts = () => { [...cats.children].forEach((b, i) => { const c = all[i], n = EFFECTS.filter((e) => T.effects[e.id].on && (c.id === 'on' || e.cat === c.id)).length; b.querySelector('i').textContent = n || ''; }); };
    const fill = () => { const q = this.find.trim().toLowerCase(), items = EFFECTS.filter((e) => (q ? (e.name + e.note).toLowerCase().includes(q) : this.cat === 'on' ? T.effects[e.id].on : e.cat === this.cat)); list.replaceChildren(...items.map((e) => this.effect(e))); if (!items.length) list.append(h('p', { class: 'mute', style: 'padding:1.2rem 0' }, q ? `No effect matches “${this.find}”.` : 'Nothing is switched on. Pick a category above and flip a switch, or press Randomize.')); };
    cats.append(...all.map((c) => h('button', { 'aria-pressed': String(this.cat === c.id), onclick: () => { this.cat = c.id; this.find = ''; this.open = null; this.render(); } }, c.name, h('i')))); const search = h('input', { type: 'text', placeholder: `Search ${EFFECTS.length} effects`, value: this.find, 'aria-label': 'Search effects', oninput: (e) => { this.find = e.target.value; fill(); } });
    box.append(cats, search, list); fill(); this.counts(); return box;
  }
  effect(e) {
    const T = this.g.trip, p = T.effects[e.id], el = h('div', { class: 'fx' + (this.open === e.id ? ' open' : '') }), check = sw(e.name, p.on && !T.sober, (v) => T.setParam(e.id, 'on', v)), power = slider(e.name + ' intensity', p.intensity, RANGES.intensity, (v) => { p.intensity = v; if (!p.on || T.sober) { T.setParam(e.id, 'on', true); check.checked = true; } else T.setParam(e.id, 'intensity', v); el.sync?.(v); }, { bare: true });
    el.append(h('div', { class: 'head' }, check, h('button', { class: 'name', onclick: () => check.click() }, e.name, h('span', {}, e.note)), power, h('button', { class: 'more', 'aria-expanded': String(this.open === e.id), 'aria-label': 'All controls for ' + e.name, onclick: () => { this.open = this.open === e.id ? null : e.id; const again = this.effect(e); el.replaceWith(again); for (const o of this.el.querySelectorAll('.fx.open')) if (o !== again) { o.classList.remove('open'); o.querySelector('.detail')?.remove(); o.querySelector('.more').textContent = '+'; } } }, this.open === e.id ? '−' : '+')));
    if (this.open === e.id) el.append(this.detail(e, p, el, power)); return el;
  }
  detail(e, p, row, power) {
    const T = this.g.trip, S = (k) => (v) => T.setParam(e.id, k, v), redo = () => { const n = this.effect(e); row.replaceWith(n); }, q = this.g.settings.quick, main = slider('Intensity', p.intensity, RANGES.intensity, (v) => { S('intensity')(v); power.sync(v); }, { fmt: pct }); row.sync = main.sync;
    const box = h('div', { class: 'detail' }, main, slider('Speed', p.speed, RANGES.speed, S('speed'), { fmt: times }), slider('Scale', p.scale, RANGES.scale, S('scale'), { fmt: times }), slider('Frequency', p.frequency, RANGES.frequency, S('frequency'), { fmt: times }));
    if (e.uses.includes('d')) box.append(slider('Direction', p.direction, RANGES.direction, S('direction'), { step: 1, fmt: (v) => v + '°' })); box.append(select('Animation', p.style, STYLES.map((s, i) => [i, s]), (v) => S('style')(+v)), slider('Wander', p.wander, RANGES.wander, S('wander'), { fmt: pct }));
    if (e.uses.includes('c')) { const pals = h('div', { class: 'pals', role: 'group', 'aria-label': 'Palette' }, PALETTES.map((c) => h('button', { style: { background: grad(c, p) }, title: c.name, 'aria-label': c.name, 'aria-pressed': String(p.palette === c.id), onclick: (ev) => { S('palette')(c.id); for (const b of pals.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); } }))); const colour = (k) => h('input', { type: 'color', value: p[k], 'aria-label': k === 'colorA' ? 'First color' : 'Second color', oninput: (ev) => { S(k)(ev.target.value); S('palette')('own'); pals.children[0].style.background = grad(PALETTES[0], p); [...pals.children].forEach((b, i) => b.setAttribute('aria-pressed', String(!i))); } }); box.append(h('div', { class: 'ctl' }, h('span', { style: 'color:inherit;text-align:left' }, 'Palette'), pals), h('div', { class: 'ctl', style: 'grid-template-columns:6.6rem 1fr 1fr' }, h('span', { style: 'color:inherit;text-align:left' }, 'Two colors'), colour('colorA'), colour('colorB'))); }
    if (e.uses.includes('b')) box.append(select('Blend', p.blend, BLENDS.map((s, i) => [i, s]), (v) => S('blend')(+v)));
    box.append(h('div', { class: 'row', style: 'margin-top:.5rem' }, h('button', { class: 'mini', onclick: () => { T.randomizeEffect(e.id); T.setParam(e.id, 'on', true); redo(); } }, 'Randomize'), h('button', { class: 'mini', onclick: () => { T.effects[e.id].seed = Math.floor(Math.random() * 1000); T.changed('param'); } }, 'New pattern'), h('button', { class: 'mini', onclick: () => T.resetEffect(e.id) }, 'Reset'), h('button', { class: 'mini', onclick: () => { const i = q.indexOf(e.id); if (i >= 0) { this.ui.toast(`Already on the quick bar, key ${i + 1}`); return; } q.pop(); q.unshift(e.id); this.g.saveSettings(); this.ui.toast(`${e.name} is now key 1 on the quick bar`); } }, 'Add to quick bar'))); return box;
  }
  lenses() {
    const g = this.g, T = g.trip, mine = h('div'); for (const p of g.profiles) mine.append(h('div', { class: 'prof' }, h('button', { onclick: () => T.loadPreset(p) }, p.name), T.presetId === p.id && T.edited && h('button', { class: 'mini', onclick: async () => { await g.saveProfile(p.name, p); this.ui.toast('Changes saved'); } }, 'Save changes'), h('button', { class: 'mini', onclick: async () => { const n = await this.ui.ask('Rename preset', p.name); if (n) await g.renameProfile(p, n); } }, 'Rename'), h('button', { class: 'mini', onclick: () => { g.duplicateProfile(p); this.render(); } }, 'Duplicate'), h('button', { class: 'mini warn', onclick: async () => { if (await this.ui.confirm(`Delete “${p.name}”?`, 'This can’t be undone.', 'Delete preset')) { await g.deleteProfile(p.id); this.render(); } } }, 'Delete')));
    if (!g.profiles.length) mine.append(h('p', { class: 'mute small' }, 'Change any preset, then press “Save as…” to keep your version here.')); return h('div', {}, lensGrid(g, this.ui), h('h3', {}, 'Your presets'), mine);
  }
  world() {
    const g = this.g, E = g.env, set = (k) => (v) => { E[k] = v; }, clock = (v) => { const m = Math.round(v * 60) % 1440, hh = Math.floor(m / 60); return `${((hh + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; }, tm = slider('Time of day', E.hour, [0, 23.99], set('hour'), { fmt: clock }); this.clock = tm; tm.style.gridTemplateColumns = '1fr minmax(8rem,46%) 4.4rem';
    return h('div', {}, h('h3', {}, 'Time and sun'), tm, toggle('Time passes', E.flow, set('flow')), slider('Length of a day', E.dayLength, [2, 120], set('dayLength'), { step: 1, fmt: (v) => v + ' min' }), slider('Sun direction', E.sunAngle, [-180, 180], set('sunAngle'), { step: 1, fmt: (v) => v + '°' }), slider('Sun height', E.sunHeight, [-1, 1], set('sunHeight'), { fmt: (v) => (v > 0 ? '+' : '') + Math.round(v * 40) + '°' }),
      h('h3', {}, 'Weather'), h('div', { class: 'cats' }, Object.entries(WEATHERS).map(([k, w]) => h('button', { 'aria-pressed': String(E.weather === k), onclick: () => { g.setWeather(k); this.render(); } }, w.name))), toggle('Weather changes by itself', !!E.auto, set('auto')), slider('Rain', E.rain, [0, 1], set('rain'), { fmt: pct }), slider('Fog', E.fog, [0, 1], set('fog'), { fmt: pct }), slider('Clouds', E.clouds, [0, 1], set('clouds'), { fmt: pct }),
      h('h3', {}, 'Sky and light'), h('div', { class: 'cats' }, Object.entries(SKIES).map(([k, w]) => h('button', { 'aria-pressed': String(E.sky === k), onclick: () => { E.sky = k; this.render(); } }, w.name))), slider('Stars', E.stars, [0, 3], set('stars'), { fmt: times }), slider('Ambient light', E.ambient, [0, 2.5], set('ambient'), { fmt: times }), slider('World brightness', E.brightness, [0.3, 2.5], set('brightness'), { fmt: times }));
  }
}
