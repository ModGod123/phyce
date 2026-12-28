// Tiny DOM helpers and the shared form controls.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'style') typeof v === 'string' ? (el.style.cssText = v) : Object.entries(v).forEach(([a, b]) => el.style.setProperty(a, b)); else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false)); return el;
}
let uid = 0;
export function slider(label, value, [lo, hi], set, { step = 0.01, fmt = (v) => v.toFixed(2), bare = false } = {}) {
  const out = h('span', {}, fmt(value)), id = 'c' + ++uid, inp = h('input', { type: 'range', id, min: lo, max: hi, step, 'aria-label': label }); inp.value = value;
  const paint = () => { inp.style.setProperty('--v', ((inp.value - lo) / (hi - lo)) * 100 + '%'); out.textContent = fmt(+inp.value); }; inp.addEventListener('input', () => { paint(); set(+inp.value); }); paint(); inp.sync = (v) => { inp.value = v; paint(); }; if (bare) return inp; const el = h('div', { class: 'ctl' }, h('label', { htmlFor: id }, label), inp, out); el.sync = inp.sync; return el;
}
export const sw = (label, on, set) => h('input', { type: 'checkbox', class: 'sw', role: 'switch', 'aria-label': label, checked: on, onchange: (e) => set(e.target.checked) });
export const toggle = (label, on, set, note) => { const id = 'c' + ++uid, s = sw(label, on, set); s.id = id; return h('div', { class: 'ctl two' }, h('label', { htmlFor: id }, label, note && h('p', {}, note)), s); };
export const select = (label, value, options, set) => { const id = 'c' + ++uid, s = h('select', { id, onchange: (e) => set(e.target.value) }, options.map(([v, n]) => h('option', { value: v }, n))); s.value = value; return h('div', { class: 'ctl' }, h('label', { htmlFor: id }, label), s, h('span')); };
export const seg = (label, value, options, set) => { const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, n]) => h('button', { 'aria-pressed': String(v === value), onclick: (e) => { for (const b of el.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); set(v); } }, n))); return el; };
export const btn = (text, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: fn }, text);
const NAMES = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', BracketLeft: '[', BracketRight: ']', Tab: 'Tab', Backquote: '`', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '=', Enter: 'Enter', Backspace: 'Backspace' };
export const keyName = (c) => NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Arrow/, '') || '—';
