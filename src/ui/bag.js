import { h, btn } from './dom.js';
import { ITEMS, SUBSTANCES, HOT, CELLS, single } from '../play/items.js';
import { pictures } from './dock.js';

const KIND = { gun: 'Weapon', throw: 'Thrown weapon', smoke: 'To smoke', bong: 'To smoke', eat: 'To take', melee: 'Close combat', roll: 'Supplies' };
const USE = { gun: 'Left click fires, right click aims, R reloads.', throw: 'Click to pull the pin and throw.', smoke: 'Click to light it, click again for the next drag.', bong: 'Click for a hit. It never runs out.', eat: 'Click to swallow it.', melee: 'Click to swing.', roll: 'Click to roll a joint.' };
/** What a cell shows in its corner: rounds for guns, how many for everything else. */
export const tally = (g, id) => { const v = g.sb.guns.inv, d = ITEMS[id]; return d.cls === 'gun' ? String(v.mag[id] || 0) : single(d) ? '' : String(v.have[id] || ''); };

/** The nine slots along the bottom of the screen. */
export class Hotbar {
  constructor(game) { this.g = game; this.el = h('div', { class: 'hot', role: 'group', 'aria-label': 'Item slots' }, Array.from({ length: HOT }, (_, i) => h('div', { class: 'hs' }, h('span', { class: 'n' }, i + 1), h('img', { alt: '', hidden: true }), h('span', { class: 'q' })))); this.fill(); }
  fill() { const v = this.g.sb.guns.inv, P = pictures(this.g.renderer); [...this.el.children].forEach((e, i) => { const id = v.cells[i], [, im, q] = e.children; e.classList.toggle('on', i === v.sel && !this.g.sb.guns.away); im.hidden = !id; if (id && im.src !== P[id]) im.src = P[id]; const t = id ? tally(this.g, id) : ''; if (q.textContent !== t) q.textContent = t; }); }
}

/** The bigger inventory: bag above, slots below, and what you've picked on the right. Drag things about, or out of the window to drop them. */
export class Bag {
  constructor(game, ui) { this.g = game; this.ui = ui; this.pick = null; }
  mount() { const v = this.g.sb.guns.inv; this.pick ??= v.cells[v.sel] ? v.sel : Math.max(0, v.cells.findIndex(Boolean)); this.el = h('section', { class: 'bag pull', 'aria-label': 'Inventory' }); this.onkey = (e) => { const n = /^Digit([1-9])$/.exec(e.code); if (n && this.at !== null) { const from = this.at ?? this.pick; if (v.cells[from]) { this.g.sb.guns.move(from, n[1] - 1); this.pick = n[1] - 1; this.render(); } } }; addEventListener('keydown', this.onkey); this.render(); return this.el; }
  unmount() { removeEventListener('keydown', this.onkey); this.ghost?.remove(); this.el?.remove(); this.el = null; }
  cell(i) {
    const g = this.g, v = g.sb.guns.inv, id = v.cells[i], P = pictures(g.renderer), d = ITEMS[id], c = h('button', { class: 'cell' + (i === this.pick ? ' on' : '') + (i === v.sel ? ' held' : '') + (id ? '' : ' none'), 'data-i': i, 'aria-label': id ? `${d.name}, ${i < HOT ? `slot ${i + 1}` : 'in the bag'}` : i < HOT ? `Slot ${i + 1}, empty` : 'Empty', onclick: () => { if (this.moved) return; this.pick = i; this.render(); }, ondblclick: () => this.hold(i), onpointerenter: () => { this.at = i; }, onpointerleave: () => { this.at = undefined; } }, i < HOT && h('span', { class: 'n' }, i + 1), id && h('img', { src: P[id], alt: '', draggable: false }), id && h('span', { class: 'q' }, tally(g, id)));
    c.addEventListener('pointerdown', (e) => { if (!id || e.button) return; const x0 = e.clientX, y0 = e.clientY; this.moved = false; const move = (m) => { if (!this.moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return; if (!this.moved) { this.moved = true; this.ghost = h('img', { class: 'ghost', src: P[id], alt: '' }); document.body.append(this.ghost); c.classList.add('lift'); } this.ghost.style.translate = `${m.clientX}px ${m.clientY}px`; const over = document.elementFromPoint(m.clientX, m.clientY)?.closest('.cell'); for (const q of this.el.querySelectorAll('.over')) q.classList.remove('over'); over?.classList.add('over'); this.el.classList.toggle('out', !this.inside(m)); }, up = (m) => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); this.ghost?.remove(); this.ghost = null; if (!this.moved) return; const to = document.elementFromPoint(m.clientX, m.clientY)?.closest('.cell'); if (to) { g.sb.guns.move(i, +to.dataset.i); this.pick = +to.dataset.i; } else if (!this.inside(m)) g.sb.guns.drop(id); this.render(); setTimeout(() => { this.moved = false; }, 0); }; addEventListener('pointermove', move); addEventListener('pointerup', up); }); return c;
  }
  inside(e) { const r = this.el.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; }
  hold(i) { const G = this.g.sb.guns, id = G.inv.cells[i]; if (!id) return; G.equip(id); this.g.setMode('play'); }
  render() {
    if (!this.el) return; const g = this.g, G = g.sb.guns, v = G.inv, focus = document.activeElement?.dataset?.i, id = v.cells[this.pick], d = ITEMS[id], row = (a, b) => Array.from({ length: b - a }, (_, k) => this.cell(a + k)), sub = SUBSTANCES[d?.sub || id];
    const info = d ? [h('img', { class: 'big', src: pictures(g.renderer)[id], alt: '' }), h('h3', {}, d.name), h('p', { class: 'mute' }, KIND[d.cls]), h('p', {}, d.cls === 'gun' ? `${v.mag[id] || 0} loaded, ${g.sb.dev.ammo ? 'endless' : v.ammo[id] || 0} spare` : d.note || `You have ${v.have[id]}`), sub && h('p', {}, sub.about), h('p', { class: 'mute' }, USE[d.cls]), h('div', { class: 'row' }, btn('Hold it', () => this.hold(this.pick)), v.have[id] > 1 && btn('Drop one', () => { G.drop(id, false); this.render(); }, 'line'), btn(v.have[id] > 1 ? 'Drop all' : 'Drop it', () => { G.drop(id); this.render(); }, 'line'))] : [h('h3', {}, 'Nothing here'), h('p', { class: 'mute' }, v.cells.some(Boolean) ? 'Pick something to see what it does.' : 'Your pockets are empty. Wizards around the city hand out free supplies, and the dev menu (~) gives you anything.')];
    this.el.replaceChildren(h('header', {}, h('h2', {}, 'Inventory'), btn('Close', () => g.setMode('play'), 'line')), h('div', { class: 'cols' }, h('div', {}, h('div', { class: 'grid' }, row(HOT, CELLS)), h('p', { class: 'cap' }, 'Slots on screen, keys 1 to 9'), h('div', { class: 'grid' }, row(0, HOT)), h('p', { class: 'mute small' }, 'Drag to rearrange. Press 1 to 9 over an item to put it in that slot. Drag it out of this window to drop it.')), h('div', { class: 'info' }, info))); if (focus !== undefined) this.el.querySelector(`[data-i="${focus}"]`)?.focus({ preventScroll: true });
  }
}
