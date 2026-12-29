import { h, btn, toggle, slider } from './dom.js';
import { WOODLANDS } from '../story/forest.js';
import { ITEMS } from '../play/items.js';
import { CARS, CAR_IDS, PAINT, paintOf } from '../play/carspecs.js';
import { carPicture } from './dock.js';

/** The dev menu behind the title screen: chapter locks, money for each mode, and ready-made starts. */
export function tools(ui) {
  const g = ui.g, U = g.settings.unlock, S = g.saves, save = () => { g.saveSettings(); ui.again(); }, play = (fn) => () => { g.audio.start(); ui.stack = []; ui.fromPlay = false; fn(); };
  const lock = (id, name) => h('div', { class: 'tool' }, toggle(`Open every ${name} chapter`, U[id], (v) => { U[id] = v; save(); }, 'Play any of them in any order. Turning this off brings the locks back'), btn('Lock them again', async () => { if (!(await ui.confirm(`Lock the ${name} chapters?`, 'Only the first chapter and the one you are on stay open. Your place, money and bag are kept.', 'Lock them'))) return; U[id] = false; if (S[id]) S[id].done = {}; await g.writeSaves(); save(); }, 'line'));
  const purse = (name, get, set, none) => h('div', { class: 'tool cashrow' }, h('span', {}, name), get() === undefined ? h('em', { class: 'mute' }, none) : [h('b', { class: 'cash' }, `$${get()}`), ...[100, 1000].map((n) => btn(`+$${n}`, async () => { set(get() + n); await g.writeSaves(); g.audio.chime(); ui.again(); }, 'line')), btn('Empty it', async () => { set(0); await g.writeSaves(); ui.again(); }, 'line')]);
  const kit = { arms: () => { for (const id in ITEMS) if (['gun', 'throw', 'melee'].includes(ITEMS[id].cls) && id !== 'fists') g.sb.guns.give(id, ITEMS[id].cls === 'throw' ? 20 : 1); for (const id in g.sb.guns.inv.ammo) g.sb.guns.inv.ammo[id] = 900; g.trade.money = 5000; } };
  return ['Dev menu', h('div', { class: 'tools' },
    h('section', {}, h('h3', {}, 'Chapters'), lock('story', 'Story'), lock('dealer', 'Dealer'), toggle('Skip the keypad', U.pad, (v) => { U.pad = v; save(); }, 'The dev menu, garage and hallucination editor open in both stories without a code')),
    h('section', {}, h('h3', {}, 'Money'), h('p', { class: 'mute small' }, 'Each mode keeps its own.'), purse('Story', () => S.story?.money, (v) => { S.story.money = v; }, 'Not started'), purse('Dealer', () => S.dealer?.money, (v) => { S.dealer.money = v; }, 'Not started'), purse('Sandbox', () => (S.auto ? S.auto.state.cash ?? 0 : undefined), (v) => { S.auto.state.cash = v; }, 'No autosave yet')),
    h('section', { class: 'wide' }, h('h3', {}, 'Start a Trippy walk in'), slider('How strong it gets', ui.walkPower ?? 1, [0.2, 2], (v) => { ui.walkPower = v; }, { fmt: (v) => '×' + v.toFixed(1) }), h('div', { class: 'woods' }, WOODLANDS.map((w, i) => h('button', { style: { '--a': w.tint, '--b': w.ground, '--c': w.glow }, onclick: play(() => g.startWalk({ wood: i, power: ui.walkPower ?? 1 })) }, h('b', {}, w.name), h('span', {}, w.line))))),
    h('section', {}, h('h3', {}, 'Start a sandbox with'), h('div', { class: 'row' }, btn('Every weapon and $5,000', play(() => { g.newGame(); kit.arms(); })), btn('No way to be hurt', play(() => { g.newGame(); g.sb.dev.god = true; kit.arms(); })), btn('Everyone against you', play(() => { g.newGame(); kit.arms(); g.sb.dev.riot = true; })), btn('Moon gravity', play(() => { g.newGame(); Object.assign(g.sb.dev, { gravity: 0.22, jump: 1.6 }); g.sb.apply(); })))),
    h('section', { class: 'wide' }, h('h3', {}, 'Start in a hyper car'), h('div', { class: 'lot' }, CAR_IDS.filter((id) => CARS[id].hypercar).map((id, i) => { const c = paintOf(id, PAINT[(i * 5) % PAINT.length]); return h('button', { onclick: play(() => { g.newGame(); g.spawnCar(id, c); }) }, h('img', { src: carPicture(g, id, c, 260, 120), alt: '' }), h('b', {}, CARS[id].name)); }))))];
}
