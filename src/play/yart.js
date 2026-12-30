import * as THREE from 'three';
import { Craft } from './goods.js';
import { FLOWERS, STRAINS, stow } from './items.js';

/** Yarts: a battery, a cart of oil screwed into the top of it, and what can be changed about each. */
export const BATTERIES = { yart: 'Box battery', yartpen: 'Pen battery' };
export const SHELLS = { black: ['Black', '#1b1c1f'], white: ['White', '#eceef0'], chrome: ['Chrome', '#cfd4d8'], rainbow: ['Rainbow', 'linear-gradient(#d9b030, #d0508a, #5a3ad8, #1fb0c0)'], red: ['Red', '#c0241f'], teal: ['Teal', '#1a8f88'], violet: ['Violet', '#6a46c4'] };
export const TIPS = { ceramic: 'White ceramic', glass: 'Clear glass', metal: 'Flared metal', black: 'Black', gold: 'Gold' };
/** Name, how high one pull gets you, how much of a cart it burns, how big the cloud is, what the screen says. */
export const HEATS = [['Low', 0.2, 1 / 30, 1.0, '2.8V'], ['Medium', 0.32, 1 / 20, 1.5, '3.2V'], ['High', 0.5, 1 / 12, 2.3, '3.7V']];
export const MAX_CARTS = 60;
export const yartDefaults = () => ({ shell: 'black', tip: 'ceramic', heat: 1, puffs: 0, cart: null });
const names = Object.keys, any = (l) => l[Math.floor(Math.random() * l.length)];
const cleanCart = (c) => (Object.hasOwn(FLOWERS, c?.strain) && c.oil > 0 ? { strain: c.strain, oil: Math.min(1, +c.oil) } : null);
/** Checks saved carts and batteries, and makes the count in your pocket match the carts that are really there. */
export function cleanYarts(raw, o) {
  o.carts = (Array.isArray(raw?.carts) ? raw.carts : []).map(cleanCart).filter(Boolean).slice(0, MAX_CARTS); if (o.carts.length) o.have.cart = o.carts.length; else delete o.have.cart; o.yarts = {};
  for (const id in BATTERIES) if (o.have[id]) { const y = raw?.yarts?.[id], d = yartDefaults(); o.yarts[id] = { shell: Object.hasOwn(SHELLS, y?.shell) ? y.shell : d.shell, tip: Object.hasOwn(TIPS, y?.tip) ? y.tip : d.tip, heat: [0, 1, 2].includes(y?.heat) ? y.heat : d.heat, puffs: Math.min(9999, Math.max(0, Math.floor(+y?.puffs || 0))), cart: cleanCart(y?.cart) }; }
}
/** What somebody in the street pays: some strains are worth more, and a part-used cart is worth less. */
export const cartPrice = (c) => Math.max(4, Math.round((18 + ((names(FLOWERS).indexOf(c.strain) * 7) % 6) * 3) * (0.25 + 0.75 * c.oil)));
export const cartName = (c) => `${STRAINS[c.strain].name}${c.oil < 0.995 ? `, ${Math.ceil(c.oil * 100)}%` : ''}`;

// ── What your hands do with them. G is the player's weapons and pockets.
const settle = (G) => { const v = G.inv, n = v.carts.length; if (n && stow(v, 'cart')) v.have.cart = n; else if (!n && v.have.cart) G.forget('cart'); G.redress(); G.g.emit('inv'); };
export function addCarts(G, list) { const v = G.inv; (v.carts ||= []).push(...list); v.carts.length = Math.min(v.carts.length, MAX_CARTS); settle(G); }
export const newCarts = (n, strain) => Array.from({ length: n }, () => ({ strain: FLOWERS[strain] ? strain : any(names(FLOWERS)), oil: 1 }));
export const batteryOf = (G, id) => ((G.inv.yarts ||= {})[id] ||= yartDefaults());
/** Screws in the loose cart at `i`; the old one goes back in your pocket. No `i` just takes the old one out. */
export function fitCart(G, id, i = -1) { const v = G.inv, y = batteryOf(G, id), c = (v.carts ||= []).splice(i, i < 0 ? 0 : 1)[0] || null; if (y.cart) v.carts.push(y.cart); y.cart = c; G.g.audio.gunClick('magIn'); settle(G); return c; }
/** The next cart along, from R. */
export function nextCart(G, id) { const G0 = G.g; if (!G.inv.carts?.length) { G0.emit('toast', 'No other carts. Shops and alley dealers sell them', 2600, { item: id }); return false; } const c = fitCart(G, id, 0); G0.emit('toast', `${cartName(c)}. ${STRAINS[c.strain].about}.`, 3200, { item: id }); return true; }
export function setYart(G, id, k, v) { batteryOf(G, id)[k] = v; G.g.audio.click(1); settle(G); }
/** Moves the cart from one battery to the other, and whatever was in that one back. */
export function swapBattery(G, a, b) { const A = batteryOf(G, a), B = batteryOf(G, b); [A.cart, B.cart] = [B.cart, A.cart]; G.g.audio.gunClick('magIn'); settle(G); }
/** One pull: burns oil and says how much of a high it is. */
export function pull(G, id) { const y = batteryOf(G, id), c = y.cart; if (!c) return 0; const [, high, oil] = HEATS[y.heat], k = Math.min(1, c.oil / oil); y.puffs = Math.min(9999, (y.puffs || 0) + 1); if (!G.sb.dev.ammo) c.oil -= oil; if (c.oil < 0.004) { y.cart = null; G.g.emit('toast', `That was the last of the ${STRAINS[c.strain].name}. R fits another cart`, 3400, { item: id }); } settle(G); return high * k; }

// ── Selling: a cart in your hand and somebody in front of you
const YES = ['“Oh, go on then.”', '“Is that the good one? Give it here.”', '“You’re a lifesaver.”', '“Don’t tell my sister.”', '“Keep the change. There isn’t any.”'], NO = ['“Not on a Tuesday.”', '“I’m working in an hour.”', '“I’ve got one, thanks.”', '“Do I look like I would?”', '“My doctor says no. He’s one to talk.”'];
export function offer(g) {
  const G = g.sb.guns, c = G.id === 'cart' && G.inv.carts?.[0], p = c && g.sb.nerve.near(g.walker.pos); if (!p || p.freeze > 0 || p.asked > g.time) return null; const price = cartPrice(c);
  return { text: `Sell them ${cartName(c)}, $${price}`, go: () => {
    p.asked = g.time + 180; p.stun = 2.4; p.yaw = Math.atan2(-(g.walker.pos.x - p.pos.x), -(g.walker.pos.z - p.pos.z)); if (Math.random() < 0.3) { g.emit('caption', any(NO), 2600); return; }
    G.inv.carts.shift(); settle(G); G.gesture = { kind: 'take', t: 0 }; g.trade.earn(price, 'for a cart'); g.emit('caption', any(YES), 2600); g.sb.police.crime('dealing', p.pos); for (let k = 0; k < 14; k++) g.parts.puff(p.pos.x, p.pos.y + 1.55, p.pos.z, -Math.sin(p.yaw) * 0.5 + (Math.random() - 0.5) * 0.3, 0.15, -Math.cos(p.yaw) * 0.5 + (Math.random() - 0.5) * 0.3, 0.05, 0.3, 1.6 + Math.random(), 0, -0.1, 5);
  } };
}

// ── Models. The mouthpiece is at the origin and everything else runs back along -z; the screen and buttons face up.
const steel = { color: '#c3c8cc', metal: 0.9, rough: 0.18 }, brassy = { color: '#b98f34', metal: 0.8, rough: 0.3 }, sq = (t, p) => Math.sign(t) * Math.abs(t) ** p, blend = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const RAINBOW = ['#d9b030', '#df7a4a', '#c8409a', '#7a38d8', '#2f62e0', '#1fb4bc'], HOT = ['#58d6ff', '#7dffb0', '#ff6a3a'], TANK = [-0.0245, -0.0485], BASE = -0.0565;
const shellAt = (y, k) => { const n = k * (RAINBOW.length - 1), i = Math.min(RAINBOW.length - 2, Math.floor(n)); return y.shell === 'rainbow' ? { color: blend(RAINBOW[i], RAINBOW[i + 1], n - i), metal: 0.75, rough: 0.2 } : { color: SHELLS[y.shell][1], metal: { chrome: 0.95, white: 0.02, black: 0.15 }[y.shell] ?? 0.45, rough: { chrome: 0.08, black: 0.45, white: 0.35 }[y.shell] ?? 0.25 }; };
/** The color of the oil: honey, tinted a little by the flower. */
export const oilColor = (c) => blend('#e39a1c', STRAINS[c.strain].leaf[0], 0.22);
// Three by five dots a letter, for the screen and the name on the front
const FONT = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', V: '55552', P: '75744', '.': '00002', Y: '55222', A: '25755', R: '65655', T: '72222' };
function print(G, text, x0, y, z0, size, m) { [...text].forEach((ch, i) => { [...(FONT[ch] || '00000')].forEach((row, r) => { for (let b = 0; b < 3; b++) if (+row & (4 >> b)) G.set(m).box(x0 - (i * 4 + b) * size, y, z0 - r * size, size * 0.96, 0.0002, size * 0.96, { faces: 't' }); }); }); }
/** A cart. `see` leaves out the glass and the oil, which are drawn as real glass when it is in your hand. */
function drawCart(G, c, tip, see) {
  const [a, b] = TANK; if (tip === 'metal' || tip === 'gold') { const m = tip === 'gold' ? { color: '#e2ae45', metal: 0.9, rough: 0.2 } : steel; G.turn(m, [[0.0018, 0], [0.0044, 0.0001], [0.0046, 0.0014], [0.0038, 0.006], [0.0034, 0.0105], [0.004, 0.015], [0.0053, 0.0185], [0.0055, 0.0215]], { dir: 'z', n: 30 }); }
  else if (tip !== 'glass' || !see) mouth(G, { ceramic: { color: '#f2f1ee', rough: 0.3 }, black: { color: '#141518', rough: 0.35 }, glass: { color: '#c9d6d8', rough: 0.06, metal: 0.1 } }[tip]);
  G.tb({ color: '#0c0c0d', rough: 0.5 }, [0, 0, -0.0215], [0, 0, -0.0228], 0.00565, 0.00565, 28).tb(steel, [0, 0, -0.0228], [0, 0, a], 0.0055, 0.0055, 28);
  const f = b + (a - b) * Math.min(1, 0.05 + c.oil * 0.9); if (!see) { if (f < a) G.tb({ color: '#dfe7e8', rough: 0.05, metal: 0.15 }, [0, 0, a], [0, 0, f], 0.0053, 0.0053, 26); G.tb({ color: oilColor(c), rough: 0.06, glow: 0.14 }, [0, 0, f], [0, 0, b], 0.0053, 0.0053, 26).bx({ color: '#8a6a1c', rough: 0.3 }, 0, 0.0052, (a + b) / 2, 0.0016, 0.0005, a - b); }
  // The post down the middle, and the wider coil it stands on with its two inlets
  G.tb(brassy, [0, 0, a], [0, 0, b + 0.0095], 0.0013, 0.0013, 14).tb(brassy, [0, 0, b + 0.0098], [0, 0, b], 0.003, 0.0031, 22); for (const x of [-0.0014, 0.0014]) G.tb({ color: '#2a1d08' }, [x, 0.0026, b + 0.0024], [x, 0.00305, b + 0.0024], 0.0006, 0.0006, 10);
  G.tb(steel, [0, 0, b], [0, 0, b - 0.0012], 0.0058, 0.0058, 28).tb(steel, [0, 0, b - 0.0012], [0, 0, b - 0.0068], 0.0055, 0.0055, 28).tb({ color: STRAINS[c.strain].leaf[1], rough: 0.4 }, [0, 0, b - 0.0026], [0, 0, b - 0.0048], 0.00556, 0.00556, 28); for (let k = 0; k < 4; k++) G.tb(steel, [0, 0, b - 0.0072 - k * 0.0011], [0, 0, b - 0.0078 - k * 0.0011], 0.0036, 0.0036, 18); G.tb(brassy, [0, 0, b - 0.0068], [0, 0, b - 0.0122], 0.0031, 0.0031, 16);
}
/** A mouthpiece: round where it meets the tank, flattened for the lips. */
function mouth(G, m) { G.mid = [0, 0, -0.011]; G.set(m).grid((u, v) => { const t = u * TAU, k = sm(Math.max(0, v - 0.08) / 0.92), cap = Math.sqrt(Math.min(1, Math.max(0, v) / 0.08)); return [sq(Math.cos(t), 0.9) * (0.0044 + 0.0011 * k) * cap, sq(Math.sin(t), 0.9) * (0.0025 + 0.003 * k) * cap, -0.0215 * Math.max(0, v)]; }, 30, 18, [0, 1, 0, 1]); G.mid = null; G.tb({ color: '#050505' }, [0, 0, -0.00005], [0, 0, 0.0001], 0.001, 0.001, 10); }
const TAU = Math.PI * 2, sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** The clear parts of the cart in your hand: the tank and any glass mouthpiece, and the oil inside. */
export function yartGlass(y) { const c = y.cart ?? y, [a, b] = TANK, G = new Craft(), O = new Craft(), f = b + (a - b) * Math.min(1, 0.05 + c.oil * 0.9); G.tb({}, [0, 0, a], [0, 0, b], 0.0055, 0.0055, 34); if (y.tip === 'glass') mouth(G, {}); O.tb({}, [0, 0, f], [0, 0, b], 0.0049, 0.0049, 30); return [G.build(), O.build()]; }
export function yartGeometry(id, y = null, see = false) {
  const G = new Craft(), full = { strain: 'bluedream', oil: 1 }; if (id === 'cart') { drawCart(G, y || full, 'ceramic', see); return G.build(); } y ||= { ...yartDefaults(), cart: full }; const c = y.cart, led = HOT[y.heat]; if (c) drawCart(G, c, y.tip, see);
  if (id === 'yartpen') {
    const z0 = BASE, z1 = -0.1385, N = y.shell === 'rainbow' ? 22 : 1; G.tb(steel, [0, 0, z0], [0, 0, z0 - 0.0012], 0.0054, 0.0058, 28); for (let k = 0; k < N; k++) { const at = (q) => z0 - 0.0012 + (z1 + 0.0022 - z0) * (q / N); G.tb(shellAt(y, (k + 0.5) / N), [0, 0, at(k)], [0, 0, at(k + 1)], 0.0058, 0.0058, 34); } G.tb(steel, [0, 0, z1 + 0.001], [0, 0, z1], 0.0058, 0.0053, 28);
    if (!c) G.tb({ color: '#0b0c0e' }, [0, 0, z0], [0, 0, z0 + 0.0002], 0.0037, 0.0037, 16); const pill = (m, r, l, y0, y1) => { for (const e of [-1, 1]) G.tb(m, [0, y0, -0.0735 + e * l], [0, y1, -0.0735 + e * l], r, r * 0.94, 22); G.bx(m, 0, (y0 + y1) / 2, -0.0735, r * 1.97, y1 - y0, l * 2); }; pill({ color: '#6c7074', metal: 0.8, rough: 0.35 }, 0.0029, 0.0032, 0.0044, 0.006); pill(steel, 0.0022, 0.0031, 0.0058, 0.0064); G.bx({ color: led, glow: 1 }, 0, 0.0057, -0.0815, 0.0022, 0.0006, 0.0007); return G.build();
  }
  // Box battery: a slim block the cart stands on, with a round fire button, a screen, and a key each side for the heat
  const hx = 0.0118, hy = 0.0066, hz = 0.0305, zc = BASE - hz, N = y.shell === 'rainbow' ? 16 : 1; G.mid = [0, 0, zc]; for (let q = 0; q < N; q++) G.set(shellAt(y, (q + 0.5) / N)).grid((u, v) => { const t = u * TAU, k = Math.max(0, 1 - Math.abs(v) ** 14) ** 0.4; return [sq(Math.cos(t), 0.36) * hx * (0.86 + 0.14 * k), sq(Math.sin(t), 0.42) * hy * (0.76 + 0.24 * k), zc - v * hz]; }, 60, Math.ceil(30 / N) + 1, [0, 1, -1 + (q / N) * 2, -1 + ((q + 1) / N) * 2]); G.mid = null;
  const S = shellAt(y, 0.1), end = { ...shellAt(y, 0) }, foot = { ...shellAt(y, 1) }; for (const [m, e] of [[end, 1], [foot, -1]]) G.bx(m, 0, 0, zc + e * (hz - 0.0004), hx * 1.7, hy * 1.5, 0.0008); G.tb(steel, [0, 0, BASE + 0.0009], [0, 0, BASE - 0.0002], 0.0058, 0.0062, 28); if (!c) G.tb({ color: '#0b0c0e' }, [0, 0, BASE + 0.0009], [0, 0, BASE + 0.0011], 0.0037, 0.0037, 16);
  for (const x of [-1, 1]) G.bx({ color: blend(S.color, '#000000', 0.45), rough: 0.6 }, x * 0.0098, hy - 0.0001, zc, 0.0004, 0.0005, 0.05); const top = hy + 0.0001, ink = { color: ['white', 'chrome'].includes(y.shell) ? '#34383d' : '#c9ced2', rough: 0.4 };
  G.tb({ color: led, glow: 0.9 }, [0, top - 0.0006, -0.0672], [0, top + 0.0002, -0.0672], 0.0043, 0.0042, 30).tb({ color: '#2a2d31', rough: 0.4 }, [0, top, -0.0672], [0, top + 0.0009, -0.0672], 0.0036, 0.0034, 28);
  G.bx({ color: '#05070a', rough: 0.05, metal: 0.2 }, 0, top, -0.0822, 0.0186, 0.001, 0.0116); const scr = top + 0.0006, lit = { color: '#dff4ff', glow: 0.85 }; print(G, HEATS[y.heat][4], 0.0084, scr, -0.0779, 0.00062, lit); print(G, String(y.puffs || 0).padStart(4, '0') + 'P', 0.0084, scr, -0.0838, 0.0005, lit);
  const n = c ? Math.ceil(c.oil * 6) : 0; for (let k = 0; k < 6; k++) G.bx({ color: k < n ? '#7fe8ff' : '#1a2a30', glow: k < n ? 0.9 : 0.05 }, -0.0072, scr, -0.0859 + k * 0.0015, 0.0026, 0.0002, 0.0011); if (c) G.bx({ color: oilColor(c), glow: 0.7 }, -0.0036, scr, -0.0822, 0.0014, 0.0002, 0.0086);
  for (const x of [-1, 1]) { G.bx({ color: '#2a2d31', rough: 0.4 }, x * 0.0052, top + 0.0002, -0.0948, 0.0056, 0.001, 0.0056).bx({ color: '#e8ecef', glow: 0.15 }, x * 0.0052, top + 0.0008, -0.0948, 0.003, 0.0002, 0.0007); if (x < 0) G.bx({ color: '#e8ecef', glow: 0.15 }, x * 0.0052, top + 0.0008, -0.0948, 0.0007, 0.0002, 0.003); } print(G, 'YART', 0.0066, top + 0.0001, -0.1035, 0.00088, ink); return G.build();
}
export const yartKey = (G, id) => { const v = G.inv, y = id === 'cart' ? v.carts?.[0] : batteryOf(G, id), c = id === 'cart' ? y : y.cart; return [y?.shell, y?.tip, y?.heat, id === 'yart' ? y.puffs : '', c?.strain, c && Math.ceil(c.oil * 16)].join(); };
export const yartNow = (G, id) => (id === 'cart' ? G.inv.carts?.[0] : batteryOf(G, id));
