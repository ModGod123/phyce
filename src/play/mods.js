import { ITEMS } from './items.js';
/** Parts that can be fitted, and what each one changes. */
export const PARTS = {
  optic: { name: 'Sight', kinds: { none: 'Iron sights', box: 'Closed red dot', reflex: 'Open reflex', holo: 'Holo sight', x2: '2× prism', x3: '3× scope', x6: '6× scope' } },
  muzzle: { name: 'Muzzle', kinds: { none: 'Bare', quiet: 'Suppressor', brake: 'Brake', comp: 'Compensator', flash: 'Flash hider', choke: 'Tight choke', duck: 'Duckbill' } },
  barrel: { name: 'Barrel', kinds: { none: 'Standard', long: 'Long', heavy: 'Heavy, fluted', ported: 'Ported' } },
  under: { name: 'Under the barrel', kinds: { none: 'Nothing', grip: 'Foregrip', angled: 'Angled grip', bipod: 'Bipod' } },
  side: { name: 'Side rail', kinds: { none: 'Nothing', laser: 'Laser', green: 'Green laser', light: 'Torch', lamp: 'Weapon light' } },
  mag: { name: 'Magazine', kinds: { none: 'Standard', fast: 'Quick pull', long: 'Extended', drum: '50-round drum', big: 'Big drum' } },
  stock: { name: 'Stock', kinds: { none: 'Standard', pad: 'Thick pad', cheek: 'Cheek riser', shells: 'Shell loops' } },
  trigger: { name: 'Trigger', kinds: { none: 'Standard', match: 'Match', hair: 'Hair trigger', gold: 'Gold, short pull' } },
  auto: { name: 'Switch', kinds: { none: 'Single shot', switch: 'Full auto' } },
  ammo: { name: 'Rounds', kinds: { none: 'Standard', hollow: 'Hollow point', ap: 'Steel core', fire: 'Incendiary', shock: 'Shock', pop: 'Popping', hue: 'Color smoke' } },
  finish: { name: 'Finish', kinds: { none: 'Factory', gold: 'Engraved gold', chrome: 'Mirror chrome', camo: 'Woodland', carbon: 'Carbon', neon: 'Neon grid', gum: 'Bubblegum', rust: 'Left outside', trip: 'Still moving' } },
  charm: { name: 'Charm', kinds: { none: 'Nothing', shroom: 'Mushroom', die: 'Lucky die', fish: 'Pufferfish', eye: 'Eye', bone: 'Little skull', carton: 'Take-out' } },
};
const LONG = ['smg', 'rifle', 'battle', 'lmg', 'sniper', 'bullpup', 'marksman'], SHOT = ['shotgun', 'sawnoff', 'drum'], BIG = ['revolver', 'magnum', 'rifle', 'battle', 'sniper', 'marksman'];
// Parts that only some guns take; the rest go on anything with that slot.
const ONLY = { box: ['pistol'], comp: ['pistol'], lamp: ['pistol'], drum: ['pistol'], gold: ['pistol'], big: ['smg', 'rifle', 'battle'], quiet: ['pistol', ...LONG, 'mpistol'], brake: ['pistol', 'magnum', 'mpistol', ...LONG], flash: ['pistol', 'mpistol', ...LONG], choke: SHOT, duck: SHOT, bipod: ['battle', 'rifle', 'bullpup', 'marksman', 'sniper'], x6: ['battle', 'lmg'], x2: ['smg', 'battle', 'lmg', 'drum', 'magnum'], x3: ['smg', 'battle', 'lmg', 'pistol', 'shotgun', 'revolver', 'magnum', 'drum'], shells: SHOT, pop: BIG };
/** What can go in one slot of one gun: [id, name] pairs. */
export const kindsFor = (id, part) => Object.entries(PARTS[part].kinds).filter(([k]) => !ONLY[k] || ONLY[k].includes(id));
const DRESS = ['finish', 'charm'];
/** Which guns take which parts. */
export const FITS = {
  pistol: ['optic', 'muzzle', 'side', 'mag', 'trigger', 'auto', 'ammo', ...DRESS], smg: ['optic', 'muzzle', 'barrel', 'under', 'side', 'mag', 'trigger', 'stock', 'ammo', ...DRESS], shotgun: ['optic', 'muzzle', 'side', 'trigger', 'stock', 'ammo', ...DRESS], rifle: ['muzzle', 'barrel', 'under', 'side', 'mag', 'trigger', 'stock', 'ammo', ...DRESS], battle: ['optic', 'muzzle', 'barrel', 'under', 'side', 'mag', 'trigger', 'stock', 'ammo', ...DRESS], lmg: ['optic', 'muzzle', 'barrel', 'side', 'trigger', 'stock', 'ammo', ...DRESS], sniper: ['muzzle', 'barrel', 'under', 'side', 'mag', 'trigger', 'stock', 'ammo', ...DRESS],
  revolver: ['optic', 'trigger', 'ammo', ...DRESS], magnum: ['optic', 'muzzle', 'trigger', 'ammo', ...DRESS], mpistol: ['muzzle', 'barrel', 'mag', 'trigger', 'ammo', ...DRESS], bullpup: ['muzzle', 'barrel', 'under', 'side', 'mag', 'trigger', 'stock', 'ammo', ...DRESS], marksman: ['muzzle', 'barrel', 'under', 'side', 'mag', 'trigger', 'stock', 'ammo', ...DRESS], drum: ['optic', 'muzzle', 'side', 'trigger', 'stock', 'ammo', ...DRESS], sawnoff: ['muzzle', 'trigger', 'ammo', ...DRESS],
  minigun: ['ammo', ...DRESS], crossbow: DRESS, railgun: DRESS, flamer: DRESS, launcher: DRESS, gl: DRESS, stun: DRESS,
};
// Height of the flat top each sight clamps to, and how far along the gun it sits.
export const RAIL = { pistol: [0.0512, 0.0], smg: [0.0725, -0.05], shotgun: [0.0625, -0.02], battle: [0.079, 0.0], lmg: [0.09, 0.0], revolver: [0.0635, -0.03], magnum: [0.0715, -0.14], drum: [0.0835, -0.02] };
// Underside of the handguard, where a foregrip clamps on.
export const UNDER = { smg: [0.003, -0.276], rifle: [0.014, -0.372], battle: [0.008, -0.288], bullpup: [0.0, -0.185], marksman: [-0.003, -0.25], sniper: [0.0, -0.36] };
export const MODES = { smg: ['auto', 'burst', 'semi'], rifle: ['auto', 'burst', 'semi'], battle: ['auto', 'semi'], lmg: ['auto', 'burst'], mpistol: ['auto', 'burst'], bullpup: ['auto', 'burst', 'semi'], drum: ['auto', 'semi'] };
/** The fire modes a gun has right now. A pistol only gets them from a switch. */
export const modesOf = (id, m) => MODES[id] || (m?.auto === 'switch' ? ['auto', 'semi'] : null);
export const modDefaults = () => Object.fromEntries(Object.keys(PARTS).map((k) => [k, 'none']));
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
  if (m.under === 'grip') { o.off = [d.off[0], d.off[1], Math.max(d.off[2], UNDER[id][1] + 0.066)]; o.kick[0] *= 0.85; o.kick[1] *= 0.7; } 
  if (m.optic === 'reflex') { o.sight = [0, ry + 0.0235]; o.dot = [0, ry + 0.0235, (RAIL[id][1] || 0) - 0.012]; o.zoom = d.zoom * 1.04; o.quick = 0.88; }
  if (m.optic === 'x2') { o.sight = [0, ry + 0.027]; o.dot = [0, ry + 0.027, (RAIL[id][1] || 0) - 0.02]; o.zoom = 2; o.ads = Math.min(d.ads, -0.19); o.spread *= 0.8; }
  if (m.optic === 'x6') { o.sight = [0, ry + 0.034]; o.dot = [0, ry + 0.034, (RAIL[id][1] || 0) - 0.05]; o.zoom = 6; o.ads = Math.min(d.ads, -0.2); o.sways = true; o.spread *= 0.5; o.quick = 1.3; }
  if (m.muzzle === 'flash') { o.dim = true; o.spread *= 0.95; o.muzzle = [o.muzzle[0], o.muzzle[1], o.muzzle[2] - 0.045]; }
  if (m.muzzle === 'choke') { o.spread *= 0.6; o.muzzle = [o.muzzle[0], o.muzzle[1], o.muzzle[2] - 0.04]; }
  if (m.muzzle === 'duck') { o.flat = true; o.muzzle = [o.muzzle[0], o.muzzle[1], o.muzzle[2] - 0.055]; }
  if (m.barrel === 'long') { o.dmg *= 1.12; o.spread *= 0.8; o.quick = (o.quick || 1) * 1.12; o.muzzle = [o.muzzle[0], o.muzzle[1], o.muzzle[2] - 0.085]; }
  if (m.barrel === 'heavy') { o.kick[0] *= 0.82; o.kick[2] *= 0.88; o.spread *= 0.88; o.quick = (o.quick || 1) * 1.16; }
  if (m.barrel === 'ported') { o.kick[0] *= 0.72; o.snd[2] *= 1.12; }
  if (m.under === 'angled') { o.off = [d.off[0], d.off[1], Math.max(d.off[2], UNDER[id][1] + 0.05)]; o.quick = (o.quick || 1) * 0.78; o.kick[1] *= 0.9; }
  if (m.under === 'bipod') { o.rest = true; o.quick = (o.quick || 1) * 1.08; }
  if (m.side === 'green') o.hipFire = 0.5;
  if (m.mag === 'fast') o.reload *= 0.74;
  if (m.mag === 'big') { o.mag = Math.round(d.mag * 2.5); o.reload *= 1.4; o.quick = (o.quick || 1) * 1.12; }
  if (m.stock === 'pad') { o.kick[0] *= 0.84; o.kick[2] *= 0.72; }
  if (m.stock === 'cheek') { o.spread *= 0.88; o.quick = (o.quick || 1) * 0.94; }
  if (m.stock === 'shells') o.reload *= 0.76;
  if (m.trigger === 'match') { o.rpm *= 1.08; o.spread *= 0.88; }
  if (m.trigger === 'hair') { o.rpm *= 1.22; o.kick[0] *= 1.12; }
  if (m.ammo === 'hollow') { o.dmg *= 1.25; o.through = 0; }
  if (m.ammo === 'ap') { o.dmg *= 0.94; o.through = 0.92; }
  if (m.ammo === 'fire') { o.dmg *= 0.85; o.burns = true; }
  if (m.ammo === 'shock') { o.dmg *= 0.4; o.stun = ITEMS.stun.stun; }
  if (m.ammo === 'pop') { o.dmg *= 0.6; o.pops = 0.35; o.rpm *= 0.7; }
  if (m.ammo === 'hue') { o.dmg *= 0.9; o.hue = true; }
  if (m.side === 'laser') o.hipFire = 0.6; if (m.mag === 'long') { o.mag = Math.round(d.mag * 1.5); o.reload *= 1.12; } if (m.mag === 'drum') { o.mag = 50; o.reload *= 1.35; } cache.set(key, o); return o;
}
// Recoil, one shot after another: [up, sideways], in multiples of the gun's kick. Learn it and you can hold it down.
const path = (n, up, side) => Array.from({ length: n }, (_, i) => [up(i), side(i)]);
export const RECOIL = {
  bullpup: path(36, (i) => (i < 1 ? 0.8 : i < 8 ? 0.95 : 0.5), (i) => Math.sin(i * 0.4) * 0.6), mpistol: path(32, (i) => (i < 6 ? 1.1 : 0.75), (i) => Math.sin(i * 0.9) * 0.9 + 0.3),
  smg: path(30, (i) => (i < 5 ? 0.9 + i * 0.05 : 0.7 - i * 0.008), (i) => Math.sin(i * 0.62) * Math.min(1, i / 4) * 0.8), rifle: path(30, (i) => (i < 1 ? 0.8 : i < 9 ? 1.05 : 0.45), (i) => (i < 4 ? 0.1 : i < 12 ? 0.55 : i < 20 ? -0.75 : 0.6)), battle: path(30, (i) => (i < 1 ? 0.9 : i < 7 ? 1.25 : 0.4), (i) => (i < 3 ? -0.1 : i < 8 ? -0.6 : i < 16 ? 0.95 : -0.85)), lmg: path(60, (i) => (i < 6 ? 1 : 0.5 + 0.15 * Math.sin(i)), (i) => 0.75 * Math.sin(i * 0.31)), minigun: path(40, (i) => (i < 12 ? 0.8 : 0.3), (i) => 0.6 * Math.sin(i * 0.17)),
};
/** Which bullets carry on through a body or a thin panel, and how much of them is left. */
export const THROUGH = { rifle: 0.55, battle: 0.62, sniper: 0.85, lmg: 0.55, revolver: 0.4, magnum: 0.5, bullpup: 0.5, marksman: 0.75, crossbow: 0.6, railgun: 0.98 };
