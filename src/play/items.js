import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Geo, L } from '../core/geo.js';
import { gunParts, isGun, CLUBS } from './gunmesh.js';
import { defaults } from '../trip/effects.js';
import { goods } from './goods.js';
import { cleanMods, fitted, MODES } from './mods.js';
const cleanModes = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([id, m]) => MODES[id]?.includes(m)));

// Guns: view / ads = where the grip sits in front of the eyes from the hip and when aiming; sight = [x, y] of the sight line; off = where the other hand holds;
// kick = [climb, sideways, push back]; port = where casings fly out; act = how the action works; mags = magazines handed out with the gun.
export const ITEMS = {
  fists: { name: 'Empty hands', cls: 'melee' },
  pistol: { name: 'Pistol', cls: 'gun', dmg: 34, rpm: 400, mag: 12, reload: 1.55, spread: 0.006, kick: [0.017, 0.35, 0.9], push: 60, zoom: 1.2, view: [0.12, -0.155, -0.4], ads: -0.4, sight: [0, 0.0585], off: 'pistol', muzzle: [0, 0.0385, -0.16], port: [0.016, 0.05, -0.052], act: 'slide', travel: 0.032, snd: [900, 0.22, 1.5] },
  smg: { name: 'SMG', cls: 'gun', dmg: 19, rpm: 850, auto: true, mag: 30, reload: 1.9, spread: 0.014, kick: [0.0078, 0.75, 0.5], push: 35, zoom: 1.25, view: [0.13, -0.175, -0.3], ads: -0.25, sight: [0, 0.0925], off: [-0.002, 0.004, -0.235], muzzle: [0, 0.036, -0.385], port: [0.018, 0.047, -0.078], act: 'bolt', travel: 0.04, snd: [1200, 0.13, 1.1] },
  shotgun: { name: 'Shotgun', cls: 'gun', dmg: 14, pellets: 9, rpm: 74, mag: 6, reload: 0.52, shells: true, spread: 0.042, kick: [0.05, 0.25, 2.3], push: 55, zoom: 1.15, view: [0.13, -0.165, -0.31], ads: -0.33, sight: [0, 0.0695], off: [0, -0.007, -0.35], muzzle: [0, 0.044, -0.655], port: [0.018, 0.046, -0.06], act: 'pump', travel: 0.095, snd: [520, 0.42, 2.2] },
  rifle: { name: 'Assault rifle', cls: 'gun', dmg: 30, rpm: 660, auto: true, mag: 30, reload: 2.05, spread: 0.007, kick: [0.0115, 0.6, 0.75], push: 60, zoom: 1.45, view: [0.13, -0.175, -0.29], ads: -0.2, sight: [0, 0.1035], off: [0, 0.012, -0.29], muzzle: [0, 0.042, -0.625], port: [0.018, 0.05, -0.055], act: 'bolt', travel: 0.045, dot: [0, 0.1035, -0.05], snd: [780, 0.24, 1.6] },
  sniper: { name: 'Sniper rifle', cls: 'gun', dmg: 140, rpm: 46, mag: 5, reload: 2.4, spread: 0.0004, hip: 0.05, kick: [0.06, 0.2, 2.8], push: 190, zoom: 6, scope: true, view: [0.13, -0.175, -0.27], ads: -0.2, sight: [0, 0.108], off: [0, -0.004, -0.27], muzzle: [0, 0.042, -0.885], port: [0.02, 0.05, -0.075], act: 'hand', travel: 0.085, snd: [420, 0.7, 2.4] },
  launcher: { name: 'Rocket launcher', cls: 'gun', rocket: true, dmg: 0, rpm: 50, mag: 1, reload: 2.6, spread: 0.002, kick: [0.045, 0.3, 2.2], push: 0, zoom: 1.4, view: [0.2, -0.2, -0.36], ads: -0.3, sight: [-0.034, 0.158], off: [0, -0.045, -0.206], muzzle: [0, 0.075, -0.8], act: 'none', travel: 0, snd: [260, 0.6, 1.8] },
  revolver: { name: 'Revolver', cls: 'gun', dmg: 72, rpm: 150, mag: 6, reload: 2.3, spread: 0.004, kick: [0.048, 0.25, 2.1], push: 120, zoom: 1.3, view: [0.12, -0.155, -0.4], ads: -0.4, sight: [0, 0.07], off: 'pistol', muzzle: [0, 0.0445, -0.245], act: 'none', travel: 0, turns: 6, snd: [560, 0.38, 2.2], about: 'Six heavy rounds' },
  stun: { name: 'Stun gun', cls: 'gun', stun: true, dmg: 6, rpm: 40, mag: 1, reload: 1.3, spread: 0.004, kick: [0.004, 0.2, 0.2], push: 10, zoom: 1.15, view: [0.12, -0.155, -0.4], ads: -0.4, sight: [0, 0.0655], off: 'pistol', muzzle: [0, 0.035, -0.185], act: 'none', travel: 0, snd: [2400, 0.16, 0.5], about: 'Drops people without killing them' },
  sawnoff: { name: 'Sawn-off', cls: 'gun', dmg: 15, pellets: 13, rpm: 190, mag: 2, reload: 0.62, shells: true, spread: 0.085, kick: [0.075, 0.3, 3.1], push: 70, zoom: 1.1, view: [0.13, -0.165, -0.34], ads: -0.35, sight: [0, 0.0675], off: [0, -0.002, -0.17], muzzle: [0, 0.046, -0.34], act: 'none', travel: 0, snd: [430, 0.5, 2.5], about: 'Two barrels, one doorway' },
  battle: { name: 'Battle rifle', cls: 'gun', dmg: 38, rpm: 590, auto: true, mag: 30, reload: 2.2, spread: 0.009, kick: [0.0155, 0.85, 1.05], push: 75, zoom: 1.35, view: [0.13, -0.175, -0.29], ads: -0.26, sight: [0, 0.1035], off: [0, 0.0, -0.245], muzzle: [0, 0.036, -0.585], port: [0.018, 0.056, -0.05], act: 'bolt', travel: 0.055, snd: [620, 0.3, 1.9], about: 'Hits hard, climbs harder' },
  lmg: { name: 'Machine gun', cls: 'gun', dmg: 32, rpm: 760, auto: true, mag: 100, reload: 3.6, spread: 0.012, kick: [0.0088, 0.9, 0.8], push: 65, zoom: 1.3, view: [0.14, -0.19, -0.28], ads: -0.24, sight: [0, 0.1105], off: [0, -0.002, -0.3], muzzle: [0, 0.046, -0.73], port: [0.026, 0.05, -0.06], act: 'bolt', travel: 0.05, snd: [560, 0.28, 1.9], heavy: 0.8, about: 'A hundred rounds before you stop' },
  minigun: { name: 'Minigun', cls: 'gun', dmg: 24, rpm: 2100, auto: true, mag: 400, reload: 4.6, spread: 0.022, kick: [0.0022, 0.8, 0.28], push: 55, zoom: 1.12, view: [0.16, -0.27, -0.3], ads: -0.34, sight: [-0.05, 0.2], off: [-0.02, 0.135, 0.03], muzzle: [0, 0.052, -0.66], port: [0.07, 0.02, 0.02], act: 'none', travel: 0, spin: true, snd: [700, 0.12, 1.4], heavy: 0.62, about: 'Hold the trigger while it spins up' },
  gl: { name: 'Grenade launcher', cls: 'gun', lob: true, dmg: 0, rpm: 95, mag: 6, reload: 0.7, shells: true, spread: 0.004, kick: [0.04, 0.3, 2.2], push: 0, zoom: 1.2, view: [0.14, -0.185, -0.29], ads: -0.28, sight: [0, 0.128], off: [0, -0.03, -0.075], muzzle: [0, 0.036, -0.36], act: 'none', travel: 0, turns: 6, snd: [240, 0.35, 1.9], about: 'Six arcing rounds that burst on impact' },
  bat: { name: 'Baseball bat', cls: 'melee', blunt: 26, pace: 0.62, about: 'Knocks people off their feet' },
  knife: { name: 'Knife', cls: 'melee', blade: 38, pace: 0.4, about: 'Fast and quiet' },
  machete: { name: 'Machete', cls: 'melee', blade: 62, pace: 0.55, about: 'Takes more than a slice' },
  grenade: { name: 'Grenade', cls: 'throw' },
  molotov: { name: 'Molotov', cls: 'throw', fire: true, about: 'Sets the ground alight for a while' },
  cigarette: { name: 'Cigarette', cls: 'smoke', puffs: 6, len: 0.082, r: 0.0042 },
  joint: { name: 'Joint', cls: 'smoke', puffs: 5, len: 0.092, r: 0.0055 },
  blunt: { name: 'Blunt', cls: 'smoke', puffs: 6, len: 0.115, r: 0.0085 },
  cigar: { name: 'Cigar', cls: 'smoke', sub: 'cigarette', gain: 1.6, puffs: 9, len: 0.135, r: 0.0092, about: 'A long, slow smoke' },
  vape: { name: 'Vape', cls: 'smoke', sub: 'cigarette', gain: 0.8, forever: true, cloud: 2.4, puffs: 1, len: 0.1, r: 0.011, note: 'Never runs out', about: 'Huge sweet clouds' },
  pipe: { name: 'Glass pipe', cls: 'smoke', sub: 'joint', gain: 0.4, forever: true, puffs: 1, len: 0.1, r: 0.012, note: 'Never runs out', about: 'One small bowl at a time' },
  papers: { name: 'Rolling kit', cls: 'roll', note: 'Rolls a fresh joint', about: 'Papers, tray and enough for a joint each time' },
  bong: { name: 'Bong', cls: 'bong', sub: 'joint', dose: 0.42, note: 'Never runs out' },
  brownie: { name: 'Brownie', cls: 'eat', sub: 'blunt', slow: 1.8, about: 'Slow to arrive, long to leave' },
  tea: { name: 'Shroom tea', cls: 'eat', sub: 'shrooms', slow: 0.6, about: 'Shrooms, but faster and gentler' },
  pill: { name: 'Pill', cls: 'eat' },
  lsd: { name: 'LSD tab', cls: 'eat' },
  shrooms: { name: 'Shrooms', cls: 'eat' },
  dmt: { name: 'DMT', cls: 'smoke', glass: true, puffs: 2, gain: 1, len: 0.1, r: 0.008, about: 'Ten minutes that feel like a year somewhere else' },
  meth: { name: 'Crystal', cls: 'smoke', glass: true, puffs: 4, len: 0.1, r: 0.0085, about: 'Fast, bright and jagged. The crash is not kind.' },
  coke: { name: 'Cocaine', cls: 'eat', snort: true, about: 'Loud confidence that keeps its hand out for more' },
  ketamine: { name: 'Ketamine', cls: 'eat', snort: true, about: 'The room walks away from you' },
  down: { name: 'Down', cls: 'eat', snort: true, about: 'Heavy, warm and very easy to not wake up from' },
  fent: { name: 'Fentanyl', cls: 'eat', about: 'A pressed blue pill. One can stop your breathing.' },
  bars: { name: 'Bars', cls: 'eat', about: 'Smooths everything flat, memory included' },
  lean: { name: 'Lean', cls: 'eat', about: 'Slow purple syrup' },
  nitrous: { name: 'Nitrous balloon', cls: 'eat', snort: true, about: 'Thirty seconds of wah-wah-wah' },
  mescaline: { name: 'Cactus', cls: 'eat', about: 'Bitter, long and full of light' },
  naloxone: { name: 'Naloxone', cls: 'eat', cure: true, about: 'A nose spray that reverses an opioid overdose' },
};
/** Things kept as one of a kind: they never stack or run out. */
export const single = (d) => d.cls === 'gun' || d.cls === 'bong' || d.cls === 'melee' || d.cls === 'roll' || !!d.forever;
export const ORDER = Object.keys(ITEMS).filter((id) => id !== 'fists');
// Pockets: the first nine cells are the slots on screen, keys 1 to 9; the rest is the bag. Each kind of item takes one cell.
export const HOT = 9, CELLS = 54;
export const invDefaults = () => ({ sel: 0, cells: Array(CELLS).fill(null), have: {}, mag: {}, ammo: {}, mods: {}, mode: {} });
/** Gives an item a cell if it has none yet: the chosen empty slot, then any slot, then the bag. */
export function stow(inv, id) { if (inv.cells.includes(id)) return true; const i = inv.cells[inv.sel] === null ? inv.sel : inv.cells.indexOf(null); if (i < 0) return false; inv.cells[i] = id; return true; }
export function cleanInv(raw) {
  const o = Object.assign(invDefaults(), { mods: cleanMods(raw?.mods), mode: cleanModes(raw?.mode) }), n = (v, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0); for (const id of ORDER) { const k = n(raw?.have?.[id], 999); if (!k) continue; o.have[id] = single(ITEMS[id]) ? 1 : k; if (ITEMS[id].cls === 'gun') { o.mag[id] = n(raw.mag?.[id], fitted(id, o.mods[id]).mag); o.ammo[id] = n(raw.ammo?.[id], 9999); } }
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
  coke: { name: 'Wired', about: 'Everything sharp, fast and far too interesting, then flat', on: 4, hold: 45, off: 25, sway: 0.05, slow: -0.12, heart: 1.75, up: true, fx: { vibrance: { intensity: 0.55 }, aberration: { intensity: 0.35, style: 4 }, radial: { intensity: 0.16, speed: 1.6 }, outline: { intensity: 0.18, palette: 'xray' }, halo: { intensity: 0.4, palette: 'xray' } } },
  meth: { name: 'Tweaking', about: 'Too bright, too quick, shapes at the edges of things', on: 6, hold: 120, off: 60, sway: 0.1, slow: -0.18, wiggle: 0.7, heart: 1.9, up: true, fx: { outline: { intensity: 0.42, palette: 'neon' }, vibrance: { intensity: 0.8 }, stutter: { intensity: 0.22 }, aberration: { intensity: 0.7, style: 4 }, motionwarp: { intensity: 0.5 }, saturation: { intensity: 0.4, speed: 1.6 }, solarize: { intensity: 0.12, speed: 1.4 } } },
  ketamine: { name: 'In the hole', about: 'Distance stretches, the floor tilts, and your body is somewhere below', on: 9, hold: 80, off: 40, sway: 1.1, slow: 0.42, lids: 0.3, heart: 0.95, fx: { depthpulse: { intensity: 0.9, speed: 0.4 }, corridor: { intensity: 0.4, speed: 0.35 }, lean: { intensity: 0.7, speed: 0.4 }, twist: { intensity: 0.45, speed: 0.4 }, slowmo: { intensity: 0.6 }, ghost: { intensity: 0.6, speed: 0.4 }, gradientmap: { intensity: 0.3, palette: 'aurora' }, horizon: { intensity: 0.6, speed: 0.4 }, pixel: { intensity: 0.12, speed: 0.3 } } },
  down: { name: 'Nodding', about: 'Warm and heavy. Your eyes keep closing without asking.', on: 10, hold: 110, off: 60, sway: 0.7, slow: 0.38, lids: 1.15, heart: 0.7, opioid: 1, fx: { halo: { intensity: 1.1, palette: 'molten' }, gradientmap: { intensity: 0.35, palette: 'molten' }, slowmo: { intensity: 0.6 }, ooze: { intensity: 0.14, speed: 0.3 }, saturation: { intensity: 0.3, speed: 0.2 }, breathetex: { intensity: 0.3, speed: 0.3 } } },
  fent: { name: 'Sinking', about: 'The strongest thing here. More than one, or one on top of another downer, stops your breathing.', on: 5, hold: 90, off: 50, sway: 0.9, slow: 0.48, lids: 1.5, heart: 0.55, opioid: 1.7, fx: { gradientmap: { intensity: 0.5, palette: 'xray' }, halo: { intensity: 1, palette: 'xray' }, slowmo: { intensity: 0.75 }, ghost: { intensity: 0.5, speed: 0.3 }, depthpulse: { intensity: 0.4, speed: 0.3 }, ooze: { intensity: 0.2, speed: 0.3 } } },
  bars: { name: 'Barred out', about: 'Flat, soft and forgetful', on: 14, hold: 140, off: 60, sway: 0.8, slow: 0.25, lids: 0.7, heart: 0.85, opioid: 0.5, fx: { gradientmap: { intensity: 0.28, palette: 'pastel' }, ghost: { intensity: 0.35, speed: 0.3 }, slowmo: { intensity: 0.4 }, posterize: { intensity: 0.15, speed: 0.2 } } },
  lean: { name: 'Leaning', about: 'The whole street tips over, slowly and in purple', on: 16, hold: 150, off: 70, sway: 0.95, slow: 0.34, lids: 0.75, heart: 0.8, opioid: 0.6, fx: { lean: { intensity: 0.9, speed: 0.35 }, gradientmap: { intensity: 0.45, palette: 'pastel' }, ooze: { intensity: 0.35, speed: 0.4 }, trails: { intensity: 0.35, palette: 'pastel' }, slowmo: { intensity: 0.5 }, halo: { intensity: 0.8, palette: 'pastel' } } },
  nitrous: { name: 'Wah-wah', about: 'Sound and sight pulse together, then it is over', on: 1.5, hold: 14, off: 9, sway: 0.6, slow: 0.35, heart: 1.2, fx: { echoes: { intensity: 0.8 }, feedback: { intensity: 0.5, palette: 'aurora' }, radial: { intensity: 0.5, speed: 2 }, pulse: { intensity: 0.9, palette: 'neon', blend: 1, speed: 1.6 }, depthpulse: { intensity: 0.8, speed: 2.2 }, swirl: { intensity: 0.35 } } },
  dmt: { name: 'Breakthrough', about: 'The world folds up and something behind it looks back', on: 5, hold: 48, off: 16, sway: 0.1, slow: 0.15, heart: 1.5, fx: { fold: { intensity: 0.9, speed: 0.7 }, fractal: { intensity: 1.2, palette: 'temple', scale: 1.3 }, impossible: { intensity: 0.8, palette: 'neon', blend: 2 }, recursion: { intensity: 0.9, palette: 'spectrum', blend: 1 }, mandala: { intensity: 1, palette: 'temple', blend: 1 }, kaleido: { intensity: 0.5, speed: 0.8, style: 1 }, droste: { intensity: 0.2, style: 1 }, vibrance: { intensity: 1 }, feedback: { intensity: 0.4, palette: 'temple' } } },
  mescaline: { name: 'Cactus light', about: 'Slow gold geometry and colors that hum', on: 40, hold: 260, off: 120, sway: 0.3, slow: 0.05, heart: 1.2, fx: { tessellate: { intensity: 0.7, palette: 'molten', blend: 2 }, sacred: { intensity: 0.6, palette: 'temple', blend: 2 }, biolum: { intensity: 0.9, palette: 'molten' }, breathe: { intensity: 0.4, speed: 0.6 }, vibrance: { intensity: 1 }, halo: { intensity: 0.8, palette: 'blotter' }, spirals: { intensity: 0.35, palette: 'molten', blend: 2 } } },
};
export const subDefaults = () => Object.fromEntries(Object.keys(SUBSTANCES).map((k) => [k, { strength: 1, length: 1 }]));

/** Tracks what the player has taken and turns it into a layer over the hallucination engine. */
export class Body {
  constructor(cfg) { this.cfg = cfg; this.taken = []; this.feel = {}; this.params = {}; for (const s of Object.values(SUBSTANCES)) for (const id in s.fx) this.params[id] ||= defaults(id); }
  /** `rush` speeds up the come-up; drinks are quicker than food. */
  take(id, amount, rush = 1) { this.onTake?.(id, amount); const last = this.taken.findLast((t) => t.id === id && t.t < 60); if (last && amount < 1) last.goal = Math.min(1.8, last.goal + amount); else this.taken.push({ id, t: 0, rush, goal: amount, amt: amount < 1 ? 0 : amount }); if (this.taken.length > 12) this.taken.shift(); }
  clear() { this.taken = []; this.od = 0; }
  /** Naloxone: opioids stop working, everything else carries on. */
  reverse() { this.taken = this.taken.filter((t) => !SUBSTANCES[t.id].opioid); this.od = 0; }
  level(t) { const s = SUBSTANCES[t.id], len = this.cfg[t.id].length, on = s.on * Math.min(1, len + 0.3), hold = s.hold * len, off = s.off * len, x = t.t, sm = (q) => q * q * (3 - 2 * q); return t.amt * this.cfg[t.id].strength * (x < on ? sm(x / on) : x < on + hold ? 1 : x < on + hold + off ? sm(1 - (x - on - hold) / off) : 0); }
  update(dt) {
    const f = { sway: 0, slow: 0, lids: 0, wiggle: 0, heart: 1, name: '', top: 0, down: 0 }, fx = {}, sum = {}; this.taken = this.taken.filter((t) => { t.t += dt * (t.t < SUBSTANCES[t.id].on ? t.rush || 1 : 1); t.amt += (t.goal - t.amt) * Math.min(1, dt * 0.7); const s = SUBSTANCES[t.id], len = this.cfg[t.id].length; return t.t < (s.on + s.hold + s.off) * len + s.on; }); for (const t of this.taken) sum[t.id] = Math.min(1.7, (sum[t.id] || 0) + this.level(t));
    for (const id in sum) { const k = sum[id], s = SUBSTANCES[id]; f.sway += s.sway * k; f.slow += s.slow * k; f.lids += (s.lids || 0) * k; f.wiggle += (s.wiggle || 0) * k; f.heart = s.heart < 1 ? f.heart : Math.max(f.heart, 1 + (s.heart - 1) * k); f.down += (s.opioid || 0) * k; if (k > f.top) { f.top = k; f.name = s.name; } for (const e in s.fx) { const v = s.fx[e].intensity * k; if (v > (fx[e]?.v || 0)) fx[e] = { v, from: s.fx[e] }; } }
    this.layer = {}; for (const e in fx) this.layer[e] = Object.assign(this.params[e], fx[e].from, { intensity: Math.min(1.5, fx[e].v), on: true }); f.slow = Math.max(-0.3, Math.min(0.5, f.slow)); f.lids = Math.min(1.9, f.lids);
    // Too many downers at once: breathing slows, the edges close in, and without naloxone the lights go out.
    this.od = Math.max(0, Math.min(1, (this.od || 0) + dt * (f.down > 2.05 ? (f.down - 1.6) * 0.055 : -0.12))); f.od = this.od; f.lids += this.od * 2.4; this.feel = f; return f;
  }
}

// ── Models. Origin at the grip, pointing along -z.
const bright = { color: '#8d9396', metal: 1, rough: 0.25 };
export function itemGeometry(id) {
  if (isGun(id)) return mergeGeometries(Object.values(gunParts(id)).map(({ geo, at }) => geo.translate(...at)));
  if (CLUBS[id]) return CLUBS[id]();
  const made = goods(id); if (made) return made;
  const G = new Geo(), box = (m, x, y, z, w, h, d) => G.set(m).box(x, y - h / 2, z, w, h, d, { faces: 'nsewtb' }), tube = (m, a, b, r, r2 = r, n = 14) => G.set(m).tube(a, b, r, r2, n);
  if (id === 'grenade') { G.set({ color: '#3d4a2c', rough: 0.6 }).sphere(0, 0.02, 0, 0.034, 16, 1.2); for (let k = -1; k <= 1; k++) tube({ color: '#2c3620', rough: 0.7 }, [0, 0.02 + k * 0.016, 0], [0, 0.023 + k * 0.016, 0], 0.0355 - Math.abs(k) * 0.003, 0.0355 - Math.abs(k) * 0.003, 18); tube(bright, [0, 0.058, 0], [0, 0.076, 0], 0.012); box(bright, 0.01, 0.07, 0.022, 0.012, 0.006, 0.05); box(bright, 0.01, 0.045, 0.045, 0.012, 0.05, 0.004); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, b = ((k + 1) / 12) * 6.2832; tube(bright, [-0.024 + Math.cos(a) * 0.012, 0.07 + Math.sin(a) * 0.012, 0], [-0.024 + Math.cos(b) * 0.012, 0.07 + Math.sin(b) * 0.012, 0], 0.0013, 0.0013, 4); } }
  else if (id === 'molotov') { const gl = { color: '#3f6b2f', rough: 0.06, metal: 0.35 }; tube(gl, [0, -0.09, 0], [0, 0.035, 0], 0.034, 0.034, 22); tube(gl, [0, 0.035, 0], [0, 0.075, 0], 0.034, 0.013, 22); tube(gl, [0, 0.075, 0], [0, 0.115, 0], 0.013, 0.0125, 16); tube({ color: '#e8dfc8', rough: 0.95 }, [0, -0.06, 0], [0, 0.01, 0], 0.0346, 0.0346, 22); tube({ color: '#c9b48a', rough: 1 }, [0, 0.11, 0], [0.012, 0.15, 0.004], 0.011, 0.008, 8); tube({ color: '#7a5a3a', rough: 1 }, [0.012, 0.15, 0.004], [0.026, 0.165, 0.01], 0.008, 0.004, 8); }
  else if (id === 'papers') { box({ color: '#2b3a33', rough: 0.5, metal: 0.4 }, 0, -0.006, 0, 0.13, 0.006, 0.09); for (const [x, z, w, d] of [[0, 0.044, 0.13, 0.003], [0, -0.044, 0.13, 0.003], [0.064, 0, 0.003, 0.09], [-0.064, 0, 0.003, 0.09]]) box({ color: '#d9a83a', metal: 0.8, rough: 0.35 }, x, 0.001, z, w, 0.011, d); box({ color: '#e9e2cf', rough: 0.9 }, -0.028, 0.004, 0.005, 0.03, 0.007, 0.06); box({ color: '#b3231f', rough: 0.5 }, -0.028, 0.0045, 0.018, 0.0305, 0.0072, 0.02); for (let k = 0; k < 16; k++) G.set({ color: k % 3 ? '#54752f' : '#7a8f3a', rough: 1 }).sphere(0.028 + Math.sin(k * 2.4) * 0.018, 0.002 + (k % 4) * 0.0022, Math.cos(k * 3.1) * 0.018, 0.0055, 6); tube({ color: '#efe6d2', rough: 0.9 }, [0.004, 0.002, -0.03], [0.055, 0.002, -0.03], 0.0034, 0.005, 10); }
  return G.build();
}
