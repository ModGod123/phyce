import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Geo, L } from '../core/geo.js';
import { gunParts, isGun } from './gunmesh.js';
import { defaults } from '../trip/effects.js';

// Guns: view / ads = where the grip sits in front of the eyes from the hip and when aiming; sight = [x, y] of the sight line; off = where the other hand holds;
// kick = [climb, sideways, push back]; port = where casings fly out; act = how the action works; mags = magazines handed out with the gun.
export const ITEMS = {
  fists: { name: 'Empty hands', cls: 'melee' },
  pistol: { name: 'Pistol', cls: 'gun', dmg: 34, rpm: 400, mag: 12, reload: 1.55, spread: 0.006, kick: [0.017, 0.35, 0.9], push: 60, zoom: 1.2, view: [0.12, -0.155, -0.4], ads: -0.4, sight: [0, 0.0585], off: 'pistol', muzzle: [0, 0.0375, -0.19], port: [0.016, 0.05, -0.055], act: 'slide', travel: 0.034, snd: [900, 0.22, 1.5] },
  smg: { name: 'SMG', cls: 'gun', dmg: 19, rpm: 850, auto: true, mag: 30, reload: 1.9, spread: 0.014, kick: [0.0078, 0.75, 0.5], push: 35, zoom: 1.25, view: [0.13, -0.175, -0.3], ads: -0.25, sight: [0, 0.0925], off: [-0.002, 0.004, -0.235], muzzle: [0, 0.036, -0.385], port: [0.018, 0.047, -0.078], act: 'bolt', travel: 0.04, snd: [1200, 0.13, 1.1] },
  shotgun: { name: 'Shotgun', cls: 'gun', dmg: 14, pellets: 9, rpm: 74, mag: 6, reload: 0.52, shells: true, spread: 0.042, kick: [0.05, 0.25, 2.3], push: 55, zoom: 1.15, view: [0.13, -0.165, -0.31], ads: -0.33, sight: [0, 0.0695], off: [0, -0.007, -0.35], muzzle: [0, 0.044, -0.655], port: [0.018, 0.046, -0.06], act: 'pump', travel: 0.095, snd: [520, 0.42, 2.2] },
  rifle: { name: 'Assault rifle', cls: 'gun', dmg: 30, rpm: 660, auto: true, mag: 30, reload: 2.05, spread: 0.007, kick: [0.0115, 0.6, 0.75], push: 60, zoom: 1.45, view: [0.13, -0.175, -0.29], ads: -0.2, sight: [0, 0.1035], off: [0, 0.012, -0.29], muzzle: [0, 0.042, -0.625], port: [0.018, 0.05, -0.055], act: 'bolt', travel: 0.045, dot: [0, 0.1035, -0.05], snd: [780, 0.24, 1.6] },
  sniper: { name: 'Sniper rifle', cls: 'gun', dmg: 140, rpm: 46, mag: 5, reload: 2.4, spread: 0.0004, hip: 0.05, kick: [0.06, 0.2, 2.8], push: 190, zoom: 6, scope: true, view: [0.13, -0.175, -0.27], ads: -0.2, sight: [0, 0.108], off: [0, -0.004, -0.27], muzzle: [0, 0.042, -0.885], port: [0.02, 0.05, -0.075], act: 'hand', travel: 0.085, snd: [420, 0.7, 2.4] },
  launcher: { name: 'Rocket launcher', cls: 'gun', rocket: true, dmg: 0, rpm: 50, mag: 1, reload: 2.6, spread: 0.002, kick: [0.045, 0.3, 2.2], push: 0, zoom: 1.4, view: [0.2, -0.2, -0.36], ads: -0.3, sight: [-0.034, 0.158], off: [0, -0.045, -0.206], muzzle: [0, 0.075, -0.8], act: 'none', travel: 0, snd: [260, 0.6, 1.8] },
  grenade: { name: 'Grenade', cls: 'throw' },
  cigarette: { name: 'Cigarette', cls: 'smoke', puffs: 6, len: 0.082, r: 0.0042 },
  joint: { name: 'Joint', cls: 'smoke', puffs: 5, len: 0.092, r: 0.0055 },
  blunt: { name: 'Blunt', cls: 'smoke', puffs: 6, len: 0.115, r: 0.0085 },
  bong: { name: 'Bong', cls: 'bong', sub: 'joint', dose: 0.42, note: 'Never runs out' },
  pill: { name: 'Pill', cls: 'eat' },
  lsd: { name: 'LSD tab', cls: 'eat' },
  shrooms: { name: 'Shrooms', cls: 'eat' },
};
export const ORDER = Object.keys(ITEMS).filter((id) => id !== 'fists');
// Pockets: the first nine cells are the slots on screen, keys 1 to 9; the rest is the bag. Each kind of item takes one cell.
export const HOT = 9, CELLS = 36;
export const invDefaults = () => ({ sel: 0, cells: Array(CELLS).fill(null), have: {}, mag: {}, ammo: {} });
/** Gives an item a cell if it has none yet: the chosen empty slot, then any slot, then the bag. */
export function stow(inv, id) { if (inv.cells.includes(id)) return true; const i = inv.cells[inv.sel] === null ? inv.sel : inv.cells.indexOf(null); if (i < 0) return false; inv.cells[i] = id; return true; }
export function cleanInv(raw) {
  const o = invDefaults(), n = (v, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0); for (const id of ORDER) { const k = n(raw?.have?.[id], 999); if (!k) continue; o.have[id] = ITEMS[id].cls === 'gun' || ITEMS[id].cls === 'bong' ? 1 : k; if (ITEMS[id].cls === 'gun') { o.mag[id] = n(raw.mag?.[id], ITEMS[id].mag); o.ammo[id] = n(raw.ammo?.[id], 9999); } }
  if (Array.isArray(raw?.cells)) raw.cells.slice(0, CELLS).forEach((id, i) => { if (o.have[id] && !o.cells.includes(id)) o.cells[i] = id; }); for (const id of ORDER) if (o.have[id]) stow(o, id); const old = o.cells.indexOf(raw?.held); o.sel = Number.isInteger(raw?.sel) ? Math.min(HOT - 1, Math.max(0, raw.sel)) : old >= 0 && old < HOT ? old : 0; return o;
}

// ── What each substance does. fx uses the hallucination engine; on / hold / off are seconds of game time, shortened from hours.
export const SUBSTANCES = {
  cigarette: { name: 'Nicotine rush', about: 'A short head rush: edges soften, pulse picks up, gone in under a minute', on: 5, hold: 20, off: 22, sway: 0.28, slow: 0, heart: 1.15, fx: { halo: { intensity: 0.3, palette: 'xray' }, aberration: { intensity: 0.4 }, radial: { intensity: 0.07, speed: 0.7 }, saturation: { intensity: 0.2, speed: 0.6 } } },
  joint: { name: 'Stoned', about: 'Warm haze, heavy eyelids, time drags a little, sound opens up', on: 14, hold: 110, off: 55, sway: 0.4, slow: 0.14, lids: 0.35, heart: 1.1, fx: { halo: { intensity: 0.65, palette: 'molten' }, trails: { intensity: 0.2, palette: 'mycelium' }, slowmo: { intensity: 0.22 }, breathetex: { intensity: 0.3, speed: 0.5 }, ooze: { intensity: 0.07, speed: 0.4, frequency: 0.5 }, vibrance: { intensity: 0.4, speed: 0.3 }, depthpulse: { intensity: 0.14, speed: 0.5 } } },
  blunt: { name: 'Very stoned', about: 'The same high, slower and thicker, with doubled vision', on: 9, hold: 150, off: 75, sway: 0.75, slow: 0.26, lids: 0.6, heart: 1.2, fx: { halo: { intensity: 0.9, palette: 'molten' }, trails: { intensity: 0.32, palette: 'mycelium' }, slowmo: { intensity: 0.4 }, ghost: { intensity: 0.3, speed: 0.4 }, breathetex: { intensity: 0.5, speed: 0.5 }, breathe: { intensity: 0.12, speed: 0.4 }, ooze: { intensity: 0.13, speed: 0.4, frequency: 0.5 }, vibrance: { intensity: 0.5, speed: 0.3 }, depthpulse: { intensity: 0.28, speed: 0.4 } } },
  pill: { name: 'Rolling', about: 'Glowing warmth, racing heart, lights bloom and jitter, colors sing', on: 20, hold: 130, off: 65, sway: 0.15, slow: -0.04, wiggle: 1, heart: 1.65, fx: { halo: { intensity: 1.2, palette: 'blotter', style: 4 }, vibrance: { intensity: 1.0 }, aberration: { intensity: 0.45, style: 4 }, pulse: { intensity: 0.45, palette: 'blotter', blend: 1, speed: 1.3 }, trails: { intensity: 0.3, palette: 'blotter' }, motionwarp: { intensity: 0.4 }, rainbow: { intensity: 0.18, palette: 'pastel', blend: 6 } } },
  lsd: { name: 'LSD', about: 'Slow onset, then breathing walls, crisp geometry, trails and shifting color', on: 36, hold: 230, off: 110, sway: 0.15, slow: 0.05, heart: 1.25, fx: { breathe: { intensity: 0.45 }, wallpulse: { intensity: 0.4 }, breathetex: { intensity: 1 }, mandala: { intensity: 0.6, palette: 'spectrum', blend: 2, scale: 1.2 }, fractal: { intensity: 0.5, palette: 'blotter', blend: 2 }, sacred: { intensity: 0.4, palette: 'neon', blend: 2, scale: 0.8 }, trails: { intensity: 0.45 }, vibrance: { intensity: 0.85 }, huecycle: { intensity: 0.28, speed: 0.4 }, aberration: { intensity: 0.4 }, kaleido: { intensity: 0.12, speed: 0.4, style: 1 } } },
  shrooms: { name: 'Shrooms', about: 'Queasy come-up, then the city turns organic: soft, breathing and alive', on: 30, hold: 200, off: 100, sway: 0.55, slow: 0.08, heart: 1.1, fx: { morph: { intensity: 0.65, speed: 0.7 }, breathe: { intensity: 0.6, speed: 0.7 }, ripple: { intensity: 0.3, speed: 0.5 }, veins: { intensity: 0.9, palette: 'mycelium', blend: 1, speed: 0.6 }, cells: { intensity: 0.4, palette: 'reef', scale: 2.2 }, flow: { intensity: 0.6, speed: 0.6 }, biolum: { intensity: 0.7, palette: 'reef' }, ooze: { intensity: 0.16, speed: 0.5, frequency: 0.6 }, saturation: { intensity: 0.4, speed: 0.5 }, lean: { intensity: 0.14, speed: 0.4 } } },
};
export const subDefaults = () => Object.fromEntries(Object.keys(SUBSTANCES).map((k) => [k, { strength: 1, length: 1 }]));

/** Tracks what the player has taken and turns it into a layer over the hallucination engine. */
export class Body {
  constructor(cfg) { this.cfg = cfg; this.taken = []; this.feel = {}; this.params = {}; for (const s of Object.values(SUBSTANCES)) for (const id in s.fx) this.params[id] ||= defaults(id); }
  take(id, amount) { const last = this.taken.findLast((t) => t.id === id && t.t < 60); if (last && amount < 1) last.goal = Math.min(1.8, last.goal + amount); else this.taken.push({ id, t: 0, goal: amount, amt: amount < 1 ? 0 : amount }); if (this.taken.length > 12) this.taken.shift(); }
  clear() { this.taken = []; }
  level(t) { const s = SUBSTANCES[t.id], len = this.cfg[t.id].length, on = s.on * Math.min(1, len + 0.3), hold = s.hold * len, off = s.off * len, x = t.t, sm = (q) => q * q * (3 - 2 * q); return t.amt * this.cfg[t.id].strength * (x < on ? sm(x / on) : x < on + hold ? 1 : x < on + hold + off ? sm(1 - (x - on - hold) / off) : 0); }
  update(dt) {
    const f = { sway: 0, slow: 0, lids: 0, wiggle: 0, heart: 1, name: '', top: 0 }, fx = {}, sum = {}; this.taken = this.taken.filter((t) => { t.t += dt; t.amt += (t.goal - t.amt) * Math.min(1, dt * 0.7); const s = SUBSTANCES[t.id], len = this.cfg[t.id].length; return t.t < (s.on + s.hold + s.off) * len + s.on; }); for (const t of this.taken) sum[t.id] = Math.min(1.7, (sum[t.id] || 0) + this.level(t));
    for (const id in sum) { const k = sum[id], s = SUBSTANCES[id]; f.sway += s.sway * k; f.slow += s.slow * k; f.lids += (s.lids || 0) * k; f.wiggle += (s.wiggle || 0) * k; f.heart = Math.max(f.heart, 1 + (s.heart - 1) * k); if (k > f.top) { f.top = k; f.name = s.name; } for (const e in s.fx) { const v = s.fx[e].intensity * k; if (v > (fx[e]?.v || 0)) fx[e] = { v, from: s.fx[e] }; } }
    this.layer = {}; for (const e in fx) this.layer[e] = Object.assign(this.params[e], fx[e].from, { intensity: Math.min(1.5, fx[e].v), on: true }); f.slow = Math.min(0.5, f.slow); this.feel = f; return f;
  }
}

// ── Models. Origin at the grip, pointing along -z.
const bright = { color: '#8d9396', metal: 1, rough: 0.25 };
export function itemGeometry(id) {
  if (isGun(id)) return mergeGeometries(Object.values(gunParts(id)).map(({ geo, at }) => geo.translate(...at)));
  const G = new Geo(), box = (m, x, y, z, w, h, d) => G.set(m).box(x, y - h / 2, z, w, h, d, { faces: 'nsewtb' }), tube = (m, a, b, r, r2 = r, n = 14) => G.set(m).tube(a, b, r, r2, n);
  if (id === 'bong') { const glass = { color: '#7fd6c2', rough: 0.05, metal: 0.35 }, dark = { color: '#1f5a52', rough: 0.1, metal: 0.3 }; const ring = (y, r) => { for (let k = 0; k < 20; k++) { const a = (k / 20) * 6.2832, b = ((k + 1) / 20) * 6.2832; tube(dark, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], 0.0028, 0.0028, 6); } }; tube(glass, [0, 0, 0], [0, -0.21, 0], 0.0195, 0.0185, 24); ring(0, 0.0205); ring(-0.075, 0.0205); ring(-0.14, 0.0205); let p = null; for (let k = 0; k <= 9; k++) { const a = (k / 9) * Math.PI, q = [0, -0.24 - Math.cos(Math.PI - a) * -0.055 - 0.01, Math.max(0.019, Math.sin(a) * 0.062)]; if (p) tube(glass, [0, p[1], 0], [0, q[1], 0], p[2], q[2], 28); p = q; } tube(dark, [0, -0.305, 0], [0, -0.315, 0], 0.046, 0.05, 28); tube(glass, [0, -0.262, -0.03], [0, -0.195, -0.088], 0.0068, 0.0068, 12); tube(dark, [0, -0.197, -0.086], [0, -0.17, -0.108], 0.0075, 0.0175, 16); tube({ color: '#4d6a2f', rough: 1 }, [0, -0.1715, -0.1068], [0, -0.17, -0.108], 0.0135, 0.0135, 14); }
  else if (id === 'grenade') { G.set({ color: '#3d4a2c', rough: 0.6 }).sphere(0, 0.02, 0, 0.034, 16, 1.2); for (let k = -1; k <= 1; k++) tube({ color: '#2c3620', rough: 0.7 }, [0, 0.02 + k * 0.016, 0], [0, 0.023 + k * 0.016, 0], 0.0355 - Math.abs(k) * 0.003, 0.0355 - Math.abs(k) * 0.003, 18); tube(bright, [0, 0.058, 0], [0, 0.076, 0], 0.012); box(bright, 0.01, 0.07, 0.022, 0.012, 0.006, 0.05); box(bright, 0.01, 0.045, 0.045, 0.012, 0.05, 0.004); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, b = ((k + 1) / 12) * 6.2832; tube(bright, [-0.024 + Math.cos(a) * 0.012, 0.07 + Math.sin(a) * 0.012, 0], [-0.024 + Math.cos(b) * 0.012, 0.07 + Math.sin(b) * 0.012, 0], 0.0013, 0.0013, 4); } }
  else if (ITEMS[id]?.cls === 'smoke') { const { len: l, r } = ITEMS[id], f = id === 'cigarette' ? 0.025 : 0.012, paper = id === 'blunt' ? { color: '#5a3820', layer: L.bark, rough: 0.9 } : { color: id === 'joint' ? '#efe6d2' : '#f6f4ee', rough: 0.85 }; tube(id === 'cigarette' ? { color: '#c98a4a', rough: 0.9 } : id === 'joint' ? { color: '#d9c9a8', rough: 0.9 } : paper, [0, 0, 0], [0, 0, -f], r * (id === 'joint' ? 0.75 : 1), r * (id === 'joint' ? 0.8 : 1), 12); tube(paper, [0, 0, -f], [0, 0, -l], r * (id === 'joint' ? 0.8 : 1), r * (id === 'joint' ? 1.35 : 1), 12); if (id === 'joint') tube({ color: '#5d7a3a', rough: 1 }, [0, 0, -l], [0, 0, -l - 0.002], r * 1.2, r * 0.8, 10); }
  else if (id === 'pill') { G.mid = [0, 0.004, 0]; tube({ color: '#ff7ab8', rough: 0.55 }, [0, 0, 0], [0, 0.007, 0], 0.0085, 0.0085, 20); tube({ color: '#ffa6d0', rough: 0.55 }, [0, 0.007, 0], [0, 0.0085, 0], 0.0085, 0.0068, 20); box({ color: '#d94f92', rough: 0.6 }, 0, 0.0088, 0, 0.001, 0.0008, 0.012); }
  else if (id === 'lsd') { const c = ['#ff2a7a', '#19e3ff', '#ffd23f', '#3dff8e']; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) box({ color: c[(i * 3 + j * 5 + (i * j)) % 4], rough: 0.85 }, -0.0075 + i * 0.005, 0.004, -0.0075 + j * 0.005, 0.0049, 0.0008, 0.0049); }
  else if (id === 'shrooms') for (const [x, z, h, r, a] of [[0, 0, 0.05, 0.013, 0.2], [0.014, 0.008, 0.038, 0.009, -0.35], [-0.013, 0.006, 0.034, 0.008, 0.5]]) { const tx = x + Math.sin(a) * h * 0.4; tube({ color: '#d8c8a4', rough: 0.9 }, [x, -0.012, z], [tx, h - 0.012, z], 0.003, 0.0024, 8); tube({ color: '#8a5a2c', rough: 0.6 }, [tx, h - 0.016, z], [tx, h - 0.006, z], r, r * 0.8, 14); tube({ color: '#a8743c', rough: 0.55 }, [tx, h - 0.006, z], [tx, h + 0.002, z], r * 0.8, 0.001, 14); }
  else if (id === 'lighter') { tube({ color: '#d8262c', rough: 0.3 }, [0, -0.045, 0], [0, 0.018, 0], 0.011, 0.011, 16); tube(bright, [0, 0.018, 0], [0, 0.034, 0], 0.0115, 0.0105, 16); tube({ color: '#3a3d40', metal: 0.9, rough: 0.4 }, [-0.004, 0.033, 0.006], [0.004, 0.033, 0.006], 0.0052, 0.0052, 12); }
  return G.build();
}
