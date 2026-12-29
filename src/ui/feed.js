import { h } from './dom.js';
import { pictures } from './dock.js';

const MONEY = /^([+−-])\$(\d+)(?:,? ?(.*))?$/, BAD = /breathing|lost |dead|fighting back|after you|too tight|damaged|couldn’t|can’t/i, LAW = /police|helicopter|arrest|let you go/i;
/** Splits a message into what happened and the rest. A line somebody says stays whole. */
export function read(t) { const m = MONEY.exec(t); if (m) return { kind: m[1] === '+' ? 'cash' : 'spent', n: +m[2], sub: m[3] ? m[3][0].toUpperCase() + m[3].slice(1) : '' }; if (/^[“"]/.test(t)) return { kind: 'said', head: t }; const i = t.search(/[.!?] /); return { kind: LAW.test(t) ? 'law' : BAD.test(t) ? 'bad' : 'note', head: i < 0 ? t.replace(/\.$/, '') : t.slice(0, i + 1).replace(/\.$/, ''), sub: i < 0 ? '' : t.slice(i + 2) }; }

/** What just happened, as short notes that stack up on the right and leave by themselves. Money adds up instead of repeating. */
export class Feed {
  constructor(game, ui) { this.g = game; this.ui = ui; this.list = []; this.el = h('div', { class: 'feed', role: 'status', 'aria-live': 'polite' }); ui.root.append(this.el); }
  add(t, ms = 3400, o = {}) {
    const m = { ...read(t), ...o }, how = this.g.settings.notes ?? 'all', playing = ['play', 'talk', 'roll'].includes(this.g.mode); if (playing && (how === 'off' || (how === 'some' && !['cash', 'spent', 'law', 'bad'].includes(m.kind)))) return; if (!this.el.isConnected) this.ui.root.append(this.el);
    const same = this.list.find((q) => q.m.kind === m.kind && (m.n ? q.m.sub === m.sub : q.t === t)); if (same) { if (m.n) { same.m.n += m.n; this.count(same); } this.stay(same, ms); same.el.animate([{ translate: '-.5rem 0' }, { translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(.2,1.6,.4,1)' }); return; }
    const pic = m.item && pictures(this.g.renderer)[m.item], q = { t, m, shown: 0 }; q.num = m.n ? h('b', { class: 'sum' }) : null; q.el = h('div', { class: 'note ' + m.kind }, pic ? h('img', { src: pic, alt: '' }) : h('i', { 'aria-hidden': 'true' }), h('div', {}, q.num || h('b', {}, m.head), m.sub && h('span', {}, m.sub))); this.el.append(q.el); this.list.push(q); if (m.n) this.count(q); while (this.list.length > 4) this.drop(this.list[0]);
    q.el.animate([{ opacity: 0, translate: '3rem 0' }, { opacity: 1, translate: '-.35rem 0', offset: 0.7 }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); this.stay(q, ms);
  }
  stay(q, ms) { clearTimeout(q.out); q.out = setTimeout(() => this.drop(q), Math.max(ms, 2200)); }
  /** The sum runs up to its new value. */
  count(q) { cancelAnimationFrame(q.run); const from = q.shown, t0 = performance.now(), sign = q.m.kind === 'cash' ? '+$' : '−$', step = (t) => { const k = Math.min(1, (t - t0) / 420); q.shown = Math.round(from + (q.m.n - from) * (1 - (1 - k) ** 3)); q.num.textContent = sign + q.shown; if (k < 1) q.run = requestAnimationFrame(step); }; step(t0); }
  drop(q) { const i = this.list.indexOf(q); if (i < 0) return; this.list.splice(i, 1); clearTimeout(q.out); const hgt = q.el.offsetHeight, a = q.el.animate([{ opacity: 1, translate: '0 0', height: hgt + 'px', marginTop: '0' }, { opacity: 0, translate: '2rem 0', height: hgt + 'px', marginTop: '0', offset: 0.55 }, { opacity: 0, translate: '2rem 0', height: '0px', marginTop: '-.4rem' }], { duration: 300, easing: 'ease-in' }); a.onfinish = () => q.el.remove(); }
  clear() { for (const q of this.list) { clearTimeout(q.out); q.el.remove(); } this.list = []; }
}
