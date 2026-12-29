import { h, slider, sw, seg, toggle, select } from './dom.js';
import { GFX, GFX_NAMES } from '../core/settings.js';
import { LOOKS } from '../core/pipeline.js';

const pct = (v) => Math.round(v * 100) + '%', Q4 = [[0, 'Low'], [1, 'Medium'], [2, 'High'], [3, 'Ultra']], metres = (v) => v + ' m';
const ABOUT = { potato: 'Runs on nearly anything', low: 'Light on older cards', medium: 'Good looks, steady speed', high: 'The intended picture', ultra: 'For fast graphics cards', cinematic: 'Film lens, film color', custom: 'Your own settings' };
// name, key, what it does, and any extra control: ['q', key] a quality row, ['s', key, label, range, format] a slider
const PAGES = {
  light: ['Light', [
    ['Sun shadows', 'shadow', 'Everything outdoors casts a shadow', ['q', 'shadowQ']], ['Soft shadow edges', 'soft', 'Sharp at the base, blurred further away'], ['Golden hour', 'golden', 'Low sun turns warm and lights the haze'], ['Moving sun', 'sunMove', 'Off freezes the time of day'],
    ['Ambient occlusion', 'ao', 'Dark corners and contact shadows'], ['Reflections', 'ssr', 'Wet streets, glass and paint mirror what’s on screen', ['q', 'ssrQ']], ['Light through skin and leaves', 'sss', 'Ears and leaves glow with the sun behind them']]],
  air: ['Air and sky', [
    ['Realistic sky', 'atmo', 'Air scatters sunlight, and distance fades to blue'], ['Volumetric clouds', 'vclouds', 'Clouds with depth that catch the light'], ['Volumetric fog', 'fog', 'Drifting haze and glowing streetlights'], ['Sun shafts', 'shafts', 'Beams between buildings and trees']]],
  camera: ['Camera', [
    ['Bloom', 'bloom', 'Bright things spill light', ['s', 'bloomAmt', 'Bloom amount', [0, 3], pct]], ['Motion blur', 'blur', 'Fast movement smears'], ['Depth of field', 'dof', 'What you look at is sharp, the rest is soft', ['s', 'dofAmt', 'Blur amount', [0.2, 2], pct]], ['ACES tone mapping', 'aces', 'Film-like highlights instead of clipping'],
    ['Color grading', 'grade', 'Applies the color look', ['look']], ['Dynamic exposure', 'autoExp', 'Your eyes adjust to dark and bright places'], ['Vignette', 'vignette', 'Darker towards the corners'], ['Chromatic aberration', 'ca', 'Color fringes at the edge of the lens'], ['Film grain', 'grain', 'Fine moving noise']]],
};

/** Graphics settings, docked at the side so every change shows on the live city. */
export class Graphics {
  constructor(ui) { this.ui = ui; this.g = ui.g; this.tab = 'light'; }
  set(k, v, quiet) { const S = this.g.settings, x = S.gfx; x[k] = v; if (x.preset !== 'custom') { x.preset = 'custom'; } const { preset, ...rest } = x; void preset; Object.assign(S.custom, rest); this.marks(); clearTimeout(this.t); const go = () => { this.g.applyGraphics(); this.g.saveSettings(); }; quiet ? (this.t = setTimeout(go, 160)) : go(); }
  marks() { for (const b of this.cards?.children || []) b.setAttribute('aria-pressed', String(b.dataset.id === this.g.settings.gfx.preset)); }
  app(k, f) { return (v) => { this.g.settings[k] = v; f?.(v); this.g.saveSettings(); }; }
  effect([name, key, note, extra]) {
    const x = this.g.settings.gfx, more = !extra ? null : extra[0] === 'q' ? seg(name + ' quality', x[extra[1]], Q4, (v) => this.set(extra[1], v)) : extra[0] === 's' ? slider(extra[2], x[extra[1]], extra[3], (v) => this.set(extra[1], v, true), { fmt: extra[4] }) : h('div', {}, seg('Color look', x.look, Object.entries(LOOKS).map(([k, l]) => [k, l.name]), (v) => this.set('look', v)), slider('Saturation', x.saturation, [0, 2], (v) => this.set('saturation', v, true), { fmt: pct }), slider('Contrast', x.contrast, [0.7, 1.4], (v) => this.set('contrast', v, true), { fmt: pct }), slider('Warmth', x.warmth, [-1, 2], (v) => this.set('warmth', v, true))), box = h('div', { class: 'effect' + (x[key] ? '' : ' off') }, h('div', { class: 'ctl two' }, h('label', {}, name, h('p', {}, note)), sw(name, x[key], (v) => { box.classList.toggle('off', !v); this.set(key, v); })), more && h('div', { class: 'more' }, more)); return box;
  }
  quality() {
    const S = this.g.settings, x = S.gfx, q = (name, k, note, opts = Q4) => h('div', { class: 'effect' }, h('div', { class: 'ctl two' }, h('label', {}, name, note && h('p', {}, note))), h('div', { class: 'more' }, seg(name, x[k], opts, (v) => this.set(k, v)))), sl = (n, k, r, o) => slider(n, x[k], r, (v) => this.set(k, v, true), o);
    return h('div', {}, q('Overall effect quality', 'fx', 'Samples used by clouds, fog and ambient occlusion'), q('Edge smoothing', 'aa', 'Max combines both kinds', [['off', 'Off'], ['fxaa', 'FXAA'], ['msaa2', '2×'], ['msaa4', '4×'], ['msaa8', '8×'], ['max', 'Max']]), q('Textures', 'tex', 'Surface detail on roads, walls and floors'), q('Particles', 'parts', 'How many sparks, flames and puffs'), q('Smoke', 'smokeQ', 'From flat puffs to lit, rolling smoke'), q('Hallucination quality', 'trip', 'Detail in patterns and warping'),
      h('div', { class: 'effect' }, sl('Render resolution', 'scale', [0.25, 2], { step: 0.05, fmt: pct }), toggle('Hold a steady frame rate', S.dyn, this.app('dyn'), 'Lowers the resolution for a moment when things get heavy'), sl('View distance', 'view', [200, 1600], { step: 20, fmt: metres }), sl('Detail distance', 'detail', [0.3, 2.5], { step: 0.05, fmt: (v) => '×' + v.toFixed(2) }), sl('People on the street', 'crowd', [0, 1], { fmt: pct })),
      h('div', { class: 'effect' }, select('FPS limit', S.fpsCap, [[0, 'None'], [30, '30'], [60, '60'], [90, '90'], [120, '120'], [144, '144']], (v) => this.app('fpsCap')(+v)), toggle('VSync', S.vsync, this.app('vsync', () => this.ui.toast('VSync changes when the game restarts')), 'Takes effect after a restart'), toggle('Performance monitor', S.showFps, this.app('showFps'), 'Frame rate, frame times and draw calls'), globalThis.desktop && toggle('Fullscreen', S.fullscreen, this.app('fullscreen', (v) => desktop.fullscreen(v)))));
  }
  comfort() { const S = this.g.settings; return h('div', {}, h('div', { class: 'effect' }, slider('Field of view', S.fov, [55, 105], this.app('fov'), { step: 1, fmt: (v) => v + '°' }), select('Event messages', S.notes ?? 'all', [['all', 'All'], ['some', 'Money and danger only'], ['off', 'Off']], this.app('notes')), slider('Camera motion', S.motion, [0, 1.5], this.app('motion'), { step: 0.05, fmt: pct }), h('p', { class: 'mute small' }, 'Steps, breathing, landings, and the pull of a moving car. Set it to 0% for a steady camera.'), slider('Look smoothing', S.lookSmooth, [0, 1], this.app('lookSmooth'), { fmt: pct })), h('div', { class: 'effect' }, toggle('Limit fast flashing', S.calm, this.app('calm', (v) => { this.g.trip.calmFlashes = v; }), 'Slows down pulsing effects'), select('Speed units', S.units, [['mph', 'mph'], ['kmh', 'km/h']], this.app('units')))); }
  render() {
    const x = this.g.settings.gfx, y = this.bodyEl?.scrollTop, same = this.last === this.tab; this.last = this.tab; const on = PAGES[this.tab], tabs = [['light', 'Light'], ['air', 'Air and sky'], ['camera', 'Camera'], ['quality', 'Quality'], ['comfort', 'Comfort']]; this.cards = h('div', { class: 'presets', role: 'group', 'aria-label': 'Quality presets' }, Object.keys(GFX_NAMES).map((id) => h('button', { 'data-id': id, 'aria-pressed': String(id === x.preset), onclick: () => { this.g.audio.click(1); this.g.usePreset(id); this.ui.again(); } }, h('b', {}, GFX_NAMES[id]), h('span', {}, ABOUT[id])))); void GFX;
    this.bodyEl = h('div', { class: 'fxs' }, on ? on[1].map((e) => this.effect(e)) : this[this.tab]()); const el = h('div', {}, this.cards, h('div', { class: 'seg tabs', role: 'tablist' }, tabs.map(([id, n]) => h('button', { role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => { this.tab = id; this.ui.again(); } }, n))), this.bodyEl); if (same && y) requestAnimationFrame(() => { this.bodyEl.scrollTop = y; }); return el;
  }
}
