import { ITEMS } from './items.js';
/** Parts that can be fitted, and what each one changes. */
export const PARTS = {
  optic: { name: 'Sight', kinds: { none: 'Iron sights', box: 'Closed red dot', holo: 'Holo sight', x3: '3× scope' } }, muzzle: { name: 'Muzzle', kinds: { none: 'Bare', quiet: 'Suppressor', brake: 'Brake', comp: 'Compensator' } }, under: { name: 'Under the barrel', kinds: { none: 'Nothing', grip: 'Foregrip' } }, side: { name: 'Side rail', kinds: { none: 'Nothing', laser: 'Laser', light: 'Torch', lamp: 'Weapon light' } }, mag: { name: 'Magazine', kinds: { none: 'Standard', long: 'Extended', drum: '50-round drum' } },
  trigger: { name: 'Trigger', kinds: { none: 'Standard', gold: 'Gold, short pull' } }, auto: { name: 'Switch', kinds: { none: 'Single shot', switch: 'Full auto' } },
};
// Parts made for one gun only.
const ONLY = { box: 'pistol', comp: 'pistol', lamp: 'pistol', drum: 'pistol' };
/** What can go in one slot of one gun: [id, name] pairs. */
export const kindsFor = (id, part) => Object.entries(PARTS[part].kinds).filter(([k]) => !ONLY[k] || ONLY[k] === id);
/** Which guns take which parts. */
export const FITS = { pistol: ['optic', 'muzzle', 'side', 'mag', 'trigger', 'auto'], smg: ['optic', 'muzzle', 'under', 'side', 'mag'], shotgun: ['optic', 'side'], rifle: ['muzzle', 'under', 'side', 'mag'], battle: ['optic', 'muzzle', 'under', 'side', 'mag'], lmg: ['optic', 'muzzle', 'side'], sniper: ['muzzle', 'side', 'mag'], revolver: ['optic'], magnum: ['optic'], mpistol: ['muzzle', 'mag'], bullpup: ['muzzle', 'side', 'mag'], marksman: ['muzzle', 'side', 'mag'], drum: ['optic', 'side'] };
// Height of the flat top each sight clamps to, and how far along the gun it sits.
export const RAIL = { pistol: [0.0512, 0.0], smg: [0.0725, -0.05], shotgun: [0.0625, -0.02], battle: [0.079, 0.0], lmg: [0.09, 0.0], revolver: [0.0635, -0.03], magnum: [0.0715, -0.14], drum: [0.0835, -0.02] };
// Underside of the handguard, where a foregrip clamps on.
export const UNDER = { smg: [0.003, -0.276], rifle: [0.014, -0.372], battle: [0.008, -0.288] };
export const MODES = { smg: ['auto', 'burst', 'semi'], rifle: ['auto', 'burst', 'semi'], battle: ['auto', 'semi'], lmg: ['auto', 'burst'], mpistol: ['auto', 'burst'], bullpup: ['auto', 'burst', 'semi'], drum: ['auto', 'semi'] };
/** The fire modes a gun has right now. A pistol only gets them from a switch. */
export const modesOf = (id, m) => MODES[id] || (m?.auto === 'switch' ? ['auto', 'semi'] : null);
export const modDefaults = () => ({ optic: 'none', muzzle: 'none', under: 'none', side: 'none', mag: 'none', trigger: 'none', auto: 'none' });
export function cleanMods(raw) { const o = {}; for (const id in FITS) { const r = raw?.[id]; if (!r || typeof r !== 'object') continue; const m = modDefaults(); let any = false; for (const k of FITS[id]) if (r[k] !== 'none' && kindsFor(id, k).some(([v]) => v === r[k])) { m[k] = r[k]; any = true; } if (any) o[id] = m; } return o; }
const cache = new Map();
/** The gun as it handles with everything fitted. */
export function fitted(id, m) {
  const d = ITEMS[id]; if (!m || !FITS[id]) return d; const key = id + Object.values(m).join(); if (cache.has(key)) return cache.get(key); const o = { ...d, kick: [...d.kick], snd: [...d.snd], fit: m }, [ry] = RAIL[id] || [0];
  if (m.optic === 'box') { o.sight = [0, ry + 0.0204]; o.dot = [0, ry + 0.0204, -0.012]; o.zoom = d.zoom * 1.1; o.spread *= 0.85; }
  if (m.optic === 'holo') { o.sight = [0, ry + 0.0275]; o.dot = [0, ry + 0.0275, (RAIL[id][1] || 0) - 0.02]; o.zoom = d.zoom * 1.08; o.spread *= 0.92; } if (m.optic === 'x3') { o.sight = [0, ry + 0.03]; o.dot = [0, ry + 0.03, (RAIL[id][1] || 0) - 0.03]; o.zoom = 3; o.ads = Math.min(d.ads, -0.2); o.sways = true; o.spread *= 0.7; }
  if (m.muzzle === 'quiet') { o.quiet = true; o.snd = [d.snd[0] * 0.62, d.snd[1] * 0.45, d.snd[2] * 0.24]; o.dmg *= 0.94; o.kick[0] *= 0.9; o.muzzle = [d.muzzle[0], d.muzzle[1], d.muzzle[2] - 0.145]; } if (m.muzzle === 'brake') { o.kick[0] *= 0.74; o.kick[1] *= 0.8; o.snd = [d.snd[0], d.snd[1], d.snd[2] * 1.15]; o.muzzle = [d.muzzle[0], d.muzzle[1], d.muzzle[2] - 0.05]; }
  if (m.muzzle === 'comp') { o.kick[0] *= 0.68; o.kick[1] *= 0.85; o.snd = [d.snd[0] * 1.05, d.snd[1], d.snd[2] * 1.12]; o.muzzle = [d.muzzle[0], d.muzzle[1], d.muzzle[2] - 0.027]; }
  if (m.trigger === 'gold') { o.rpm *= 1.25; o.spread *= 0.92; } if (m.auto === 'switch') { o.auto = true; o.rpm = 1100; o.kick[0] *= 0.8; o.kick[2] *= 0.75; o.path = 'mpistol'; }
  if (m.under === 'grip') { o.off = [d.off[0], d.off[1], Math.max(d.off[2], UNDER[id][1] + 0.066)]; o.kick[0] *= 0.85; o.kick[1] *= 0.7; } if (m.side === 'laser') o.hipFire = 0.6; if (m.mag === 'long') { o.mag = Math.round(d.mag * 1.5); o.reload *= 1.12; } if (m.mag === 'drum') { o.mag = 50; o.reload *= 1.35; } cache.set(key, o); return o;
}
// Recoil, one shot after another: [up, sideways], in multiples of the gun's kick. Learn it and you can hold it down.
const path = (n, up, side) => Array.from({ length: n }, (_, i) => [up(i), side(i)]);
export const RECOIL = {
  bullpup: path(36, (i) => (i < 1 ? 0.8 : i < 8 ? 0.95 : 0.5), (i) => Math.sin(i * 0.4) * 0.6), mpistol: path(32, (i) => (i < 6 ? 1.1 : 0.75), (i) => Math.sin(i * 0.9) * 0.9 + 0.3),
  smg: path(30, (i) => (i < 5 ? 0.9 + i * 0.05 : 0.7 - i * 0.008), (i) => Math.sin(i * 0.62) * Math.min(1, i / 4) * 0.8), rifle: path(30, (i) => (i < 1 ? 0.8 : i < 9 ? 1.05 : 0.45), (i) => (i < 4 ? 0.1 : i < 12 ? 0.55 : i < 20 ? -0.75 : 0.6)), battle: path(30, (i) => (i < 1 ? 0.9 : i < 7 ? 1.25 : 0.4), (i) => (i < 3 ? -0.1 : i < 8 ? -0.6 : i < 16 ? 0.95 : -0.85)), lmg: path(60, (i) => (i < 6 ? 1 : 0.5 + 0.15 * Math.sin(i)), (i) => 0.75 * Math.sin(i * 0.31)), minigun: path(40, (i) => (i < 12 ? 0.8 : 0.3), (i) => 0.6 * Math.sin(i * 0.17)),
};
/** Which bullets carry on through a body or a thin panel, and how much of them is left. */
export const THROUGH = { rifle: 0.55, battle: 0.62, sniper: 0.85, lmg: 0.55, revolver: 0.4, magnum: 0.5, bullpup: 0.5, marksman: 0.75, crossbow: 0.6, railgun: 0.98 };
