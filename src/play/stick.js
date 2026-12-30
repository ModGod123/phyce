import * as THREE from 'three';
import { L } from '../core/geo.js';
import { Craft } from './goods.js';
import { FLOWERS, STRAINS } from './items.js';

/** Things that burn: what each one is, how it was made, and what is left of it. Every joint and blunt is its own, with a number. */
export const SIZES = {
  single: { name: 'Classic', about: 'A short paper, quick to roll', gives: 'joint', L: 0.078, W: 0.038, r: 0.0034, fat: 0.0019, need: 230, puffs: 5, color: '#f6f0e0', gum: '#e9dcb8' },
  king: { name: 'King size', about: 'Long and slim, for sharing', gives: 'joint', L: 0.108, W: 0.046, r: 0.0036, fat: 0.0031, need: 360, puffs: 8, color: '#e9d8b4', gum: '#cdb788' },
  blunt: { name: 'Blunt wrap', about: 'Thick brown leaf that burns slowly', gives: 'blunt', L: 0.104, W: 0.056, r: 0.0046, fat: 0.0034, need: 470, puffs: 9, color: '#9a6640', gum: '#7b4c2b' },
  dutch: { name: 'Dutchie', about: 'A whole cigar, split, emptied and rolled back up. Fat, dark and slow', gives: 'blunt', L: 0.11, W: 0.064, r: 0.0052, fat: 0.004, need: 540, puffs: 12, color: '#6b3f22', gum: '#4f2c17' },
};
export const GRADES = [[0.9, 'A museum piece', 'S'], [0.77, 'Beautifully rolled', 'A'], [0.62, 'A proper joint', 'B'], [0.45, 'It’ll smoke', 'C'], [0.28, 'A bit of a canoe', 'D'], [0, 'A twig with ambitions', 'F']];
export const gradeOf = (q) => GRADES.find(([v]) => q >= v);
const OWN = ['joint', 'blunt'], MOST = 200, clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(+v) ? +v : a)), rnd = (k) => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** A new one: a number nobody else has, and everything that decides how it looks and smokes. */
export function stick(v, o) { v.serial = (v.serial || 0) + 1; const S = SIZES[o.size]; return { uid: v.serial, id: S.gives, size: o.size, strain: o.strain, q: +clamp(o.q, 0, 1).toFixed(3), tight: +(o.tight ?? 0.9).toFixed(2), seal: +(o.seal ?? 1).toFixed(2), lumps: +(o.lumps ?? 0.2).toFixed(2), twist: +(o.twist ?? 2.4).toFixed(2), puffs: S.puffs, burn: 0, own: !!o.own }; }
/** Somebody else's rolling: decent, never brilliant. */
const bought = (v, id, strain) => { const r = Math.random, all = Object.keys(FLOWERS), q = 0.46 + 0.38 * r(); return stick(v, { size: id === 'blunt' ? (r() < 0.6 ? 'blunt' : 'dutch') : r() < 0.6 ? 'king' : 'single', strain: FLOWERS[strain] ? strain : all[Math.floor(r() * all.length)], q, tight: 0.78 + r() * 0.4, seal: 0.75 + r() * 0.25, lumps: (1 - q) * 0.8, twist: 1 + r() * 2.4 }); };
/** The pile of one kind, bottom first. The last one is on top, and is the next to be lit. */
export const pile = (v, id) => (v.rolled || []).filter((r) => r.id === id);
/** Keeps the pile and the count in your pocket the same length. New ones that nobody described are somebody else's. */
export function settle(v) { v.rolled ||= []; for (const id of OWN) { let L = pile(v, id); const n = Math.min(MOST, v.have[id] || 0); while (L.length > n) { v.rolled.splice(v.rolled.indexOf(L.shift()), 1); } for (let k = L.length; k < n; k++) v.rolled.unshift(bought(v, id)); } return v.rolled; }
export function toTop(v, r) { const i = v.rolled.indexOf(r); if (i >= 0) v.rolled.push(...v.rolled.splice(i, 1)); }
/** Checks what a save says about them. Older saves had no numbers, so those get one now. */
export function cleanSticks(raw, o) {
  const seen = new Set(), list = Array.isArray(raw?.rolled) ? raw.rolled.slice(-MOST * 2) : []; o.serial = Math.floor(clamp(raw?.serial, 0, 1e9)); for (const r of list) if (Number.isInteger(r?.uid) && r.uid > 0 && r.uid < 1e9) o.serial = Math.max(o.serial, r.uid);
  o.rolled = list.filter((r) => OWN.includes(r?.id) && Object.hasOwn(FLOWERS, r.strain)).map((r) => { const size = Object.hasOwn(SIZES, r.size) && SIZES[r.size].gives === r.id ? r.size : r.id === 'blunt' ? 'blunt' : r.puffs > 5 ? 'king' : 'single', n = stick(o, { size, strain: r.strain, q: r.q, tight: clamp(r.tight ?? 0.9, 0.2, 2), seal: clamp(r.seal ?? 1, 0, 1), lumps: clamp(r.lumps ?? 0.2, 0, 1), twist: clamp(r.twist ?? 2.4, 0, 6), own: r.own ?? true }); n.burn = clamp(r.burn, 0, 0.98); if (Number.isInteger(r.uid) && r.uid > 0 && !seen.has(r.uid)) n.uid = r.uid; seen.add(n.uid); return n; });
  settle(o);
}
/** How it smokes: how many pulls are in it, how much each one gives you, and what is wrong with it. */
export function smokes(r) { const canoe = r.seal < 0.7, stiff = r.tight > 1.25, all = Math.max(2, Math.round(r.puffs * (0.6 + 0.5 * r.q) * (canoe ? 0.7 : 1))); return { all, pull: (0.7 + 0.75 * r.q) * (stiff ? 0.6 : 1), say: r.q > 0.75 ? 'It draws perfectly.' : stiff ? 'You have to pull hard. It’s rolled too tight.' : canoe ? 'It’s burning down one side.' : 'It draws all right.' }; }
export const tag = (r) => '#' + String(r.uid).padStart(4, '0');

// ── What they look like
const PLAIN = {
  cigarette: { L: 0.084, r: 0.0041, fat: 0, tip: 0.026, color: '#f7f5ef', fill: ['#8a5a2c', '#a8733c', '#6b431f'], cork: true, q: 1, lumps: 0.02, tight: 1, seal: 1, twist: 0, uid: 3 },
  cigar: { L: 0.135, r: 0.0088, fat: 0.0004, tip: 0, color: '#7a4526', fill: ['#6b431f', '#8a5a2c', '#4a2c14'], leaf: true, band: true, q: 0.95, lumps: 0.08, tight: 1, seal: 1, twist: 0, uid: 8 },
  nightroll: { L: 0.1, r: 0.0046, fat: 0.0026, tip: 0.018, color: '#24463a', fill: ['#17382e', '#2a5f4a', '#3a7a5c'], leaf: true, vein: '#7fe0b4', q: 0.85, lumps: 0.15, tight: 0.95, seal: 1, twist: 2.6, uid: 5 },
};
export const burns = (id) => OWN.includes(id) || Object.hasOwn(PLAIN, id);
const shapeOf = (id, r) => { if (!r) return PLAIN[id] || shapeOf(id, { size: id === 'blunt' ? 'blunt' : 'king', strain: 'ogkush', q: 0.8, lumps: 0.15, tight: 0.95, seal: 1, twist: 2.4, uid: 7 }); const S = SIZES[r.size], leaf = S.gives === 'blunt'; return { L: S.L, r: S.r, fat: S.fat, tip: leaf ? 0 : 0.019, color: S.color, leaf, fill: STRAINS[r.strain].leaf, hair: STRAINS[r.strain].hair, ...r }; };
/** How far along it is burning, from the mouth end. */
export const coal = (id, r, burn = 0) => { const S = shapeOf(id, r), stub = S.tip + 0.012; return stub + (S.L - stub) * (1 - burn); };
const noise = (x, s) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return (rnd(i + s * 17.3) * (1 - k) + rnd(i + 1 + s * 17.3) * k) * 2 - 1; }, col = new THREE.Color(), c2 = new THREE.Color();
/** Rolled paper or leaf from the mouth (z 0) towards -z. burn is how much has gone, ash how much hangs on the end in metres; lit says whether the end has ever been lit. */
export function stickGeometry(id, r = null, burn = 0, ash = 0, lit = burn > 0) {
  const S = shapeOf(id, r), G = new Craft(), sd = S.uid % 97, bad = 1 - S.q, end = coal(id, r, burn), wick = lit ? 0 : Math.min(0.011, 0.0035 + S.twist * 0.0024) * (S.twist > 0.3 ? 1 : 0), K = 46, N = 30, slack = 1.05 - 0.13 * (clamp(S.tight, 0.5, 1.5) - 0.8), open = S.seal < 0.85 ? 1 - S.seal : 0;
  // How fat it is at z, how it sags, and how far the seam has crept round
  const rad = (z) => (S.r + S.fat * Math.pow(Math.min(1, z / S.L), 0.85)) * slack * (1 + S.lumps * 0.17 * noise(z * 95, sd) + 0.012 * noise(z * 420, sd + 3)) * (S.band ? (z < 0.012 ? 0.45 + 0.55 * Math.sqrt(1 - (1 - z / 0.012) ** 2) : 1) : 1), sag = (z) => -(S.tight < 0.72 ? 0.0042 : 0.0016) * bad * Math.sin((z / S.L) * Math.PI) - 0.0006 * noise(z * 30, sd + 9) * bad, seam = (z) => 1.9 + z * (S.leaf ? 34 : 9) + 0.12 * noise(z * 60, sd + 5);
  const at = (a, z, dr = 0) => { const ov = 1 + 0.07 * bad * Math.cos(2 * a + sd), q = rad(z) + dr; return [Math.cos(a) * q * ov, Math.sin(a) * q * (2 - ov) + sag(z), -z]; };
  const base = G.count, near = (d) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  for (let i = 0; i <= K; i++) { const z = (i / K) * end; for (let j = 0; j <= N; j++) {
    const a = (j / N) * Math.PI * 2, w = near(a - seam(z)), lift = w < 0.42 ? 0.00013 + open * 0.0016 * Math.max(0, noise(z * 40, sd + 21) + 0.45) * (1 - w / 0.42) : 0, p = at(a, z, lift), full = z > S.tip + 0.002 ? 1 : 0, left = end - z;
    col.set(S.color).multiplyScalar(0.96 + 0.05 * noise(z * 900 + a * 3, sd) + (S.leaf ? 0.2 * noise(z * 55 + a * 1.7, sd + 2) + 0.1 * noise(z * 260 - a * 5, sd + 6) : 0)); if (!S.leaf && i % 2) col.multiplyScalar(0.975); // laid lines in paper, mottling in leaf
    if (S.leaf) { const v = Math.abs(Math.sin(z * 150 + a * 1.4 + 0.5 * noise(z * 80, sd))); if (v < 0.13) col.lerp(c2.set(S.vein || '#c08a58'), S.vein ? 0.75 : 0.3); }
    if (S.cork && z < S.tip) { col.set('#d2965a').multiplyScalar(0.93 + 0.14 * rnd(i * 31 + j * 7)); if (rnd(i * 13 + j * 3) > 0.86) col.multiplyScalar(0.72); if (Math.abs(z - S.tip + 0.002) < 0.0011) col.set('#d9ad4a'); }
    else if (full && !S.leaf) col.lerp(c2.set(S.fill[(i * 5 + j) % S.fill.length]), 0.05 + 0.12 * Math.max(0, noise(z * 260 + a * 2, sd + 11))); // the flower shows through
    if (w < 0.09) col.multiplyScalar(0.86); if (open && w < 0.3 && lift > 0.0004) col.lerp(c2.set(S.fill[j % S.fill.length]), 0.75);
    if (S.band && z > 0.028 && z < 0.045) col.set(z < 0.0295 || z > 0.0435 ? '#d8ab45' : '#8f1f1c');
    if (lit && left < 0.0085) { const k = left / 0.0085 + 0.16 * noise(a * 3, sd + burn * 40); col.lerp(c2.set(k < 0.2 ? '#0d0b0a' : k < 0.45 ? '#2a1a10' : '#6b4526'), Math.min(1, Math.max(0, 1.12 - k * k * 1.1))); } // scorched just behind the coal
    G.set({ color: '#' + col.getHexString(), rough: S.band && z > 0.028 && z < 0.045 ? 0.3 : S.leaf ? 0.74 : 0.92, metal: 0 }); const n = [Math.cos(a), Math.sin(a), 0]; G.v(...p, ...n, z * 40, a); } }
  for (let i = 0; i < K; i++) for (let j = 0; j < N; j++) { const a = base + i * (N + 1) + j, b = a + N + 1; G.i.push(a, b + 1, b, a, a + 1, b + 1); }
  // Mouth end: a card filter coiled round a little W, a cork tip, a cut leaf end or a cigar's cap
  const y0 = sag(0), R0 = rad(0.0004), pack = (z, R, n, y, s = 1, dir = 1) => { for (let k = 0; k < n; k++) { const a = k * 2.39996, d = R * 0.86 * Math.sqrt((k + 0.5) / n), c = k % 11 === 4 && S.hair ? S.hair : S.fill[k % S.fill.length], x = Math.cos(a) * d, q = Math.sin(a) * d + y, t = rnd(k + sd) * 6.28; G.tb({ color: c, rough: 0.95 }, [x, q, z], [x + Math.cos(t) * 0.0011 * s, q + Math.sin(t) * 0.0011 * s, z + dir * 0.0005 * rnd(k + 5)], 0.00052 * s, 0.00022 * s, 5); } G.tb({ color: S.fill[0], rough: 1 }, [0, y, z - dir * 0.0012], [0, y, z - dir * 0.0003], R * 0.95, R * 0.95, 20); };
  if (S.cork) { G.tb({ color: '#f4efe2', rough: 1 }, [0, y0, -0.0008], [0, y0, -0.0003], R0 * 0.94, R0 * 0.94, 24); for (let k = 0; k < 40; k++) { const a = k * 2.4, d = R0 * 0.88 * Math.sqrt(k / 40); G.set({ color: k % 2 ? '#fffaf0' : '#dcd3bf', rough: 1 }).sphere(Math.cos(a) * d, Math.sin(a) * d + y0, -0.0003, 0.00033, 4); } }
  else if (S.tip) { let p = null; for (let k = 0; k <= 84; k++) { const u = k / 84, q = u < 0.24 ? [(u / 0.24 - 0.5) * R0 * 0.95, (Math.abs(((u / 0.24) * 4) % 2 - 1) - 0.5) * R0 * 0.62] : (() => { const a = 0.6 + (u - 0.24) * 24, d = R0 * (0.56 + 0.4 * ((u - 0.24) / 0.76)); return [Math.cos(a) * d, Math.sin(a) * d]; })(); if (p) for (const z of [-0.0003, -0.0008]) G.tb({ color: '#d9c493', rough: 0.95 }, [p[0], p[1] + y0, z], [q[0], q[1] + y0, z], 0.00022, 0.00022, 5); p = q; } G.tb({ color: '#5b4d35', rough: 1 }, [0, y0, -0.0035], [0, y0, -0.003], R0 * 0.94, R0 * 0.94, 20); }
  else if (!S.band) pack(-0.0004, R0, 60, y0, 1, 1); else G.tb({ color: '#4a2a17', rough: 0.9 }, [0, y0, -0.0002], [0, y0, 0.0001], R0 * 0.8, R0 * 0.5, 18);
  const y1 = sag(end), R1 = rad(end);
  if (wick) { const T = 11, M = 26, b2 = G.count; for (let i = 0; i <= T; i++) { const u = i / T, q = R1 * (u < 0.3 ? 1 - 0.75 * (u / 0.3) ** 1.6 : 0.25 + 0.16 * Math.sin(u * 6) * (1 - u)) + 0.0001, z = -end - u * wick; for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI * 2, tw = a + u * S.twist * 2.6, rr = q * (1 - (0.12 + 0.3 * u) * Math.abs(Math.sin(a * 3.5 + u * S.twist * 4))); G.set({ color: '#' + col.set(S.color).multiplyScalar(0.8 + 0.2 * Math.abs(Math.cos(a * 3.5 + u * S.twist * 4))).getHexString(), rough: 0.93 }); G.v(Math.cos(tw) * rr, Math.sin(tw) * rr + y1 + u * 0.0006 * noise(u * 3, sd), z, Math.cos(tw), Math.sin(tw), -0.4, u, a); } } for (let i = 0; i < T; i++) for (let j = 0; j < M; j++) { const a = b2 + i * (M + 1) + j, b = a + M + 1; G.i.push(a, b + 1, b, a, a + 1, b + 1); } }
  else if (!lit) pack(-end + 0.0002, R1, 70, y1, 1.1, -1);
  else { // The coal and the ash it leaves: flaky grey layers with fire in the cracks nearest the paper
    const A = Math.max(0.0016, ash), T = Math.max(3, Math.round(A / 0.0009)), M = 26, b2 = G.count, R = (a, u) => R1 * (0.99 - 0.16 * u - 0.1 * (u > 0.96 ? 1 : 0)) * (1 + 0.075 * noise(a * 3.2 + Math.floor(u * T * 0.7) * 5.1, sd) + 0.05 * noise(u * T * 1.7, sd + 7)); for (let i = 0; i <= T; i++) { const u = i / T; for (let j = 0; j <= M; j++) { const a = (j % M / M) * Math.PI * 2, q = R(a, u), hot = Math.max(0, 1 - (u * A) / 0.0022), crack = noise(a * 5 + u * 9, sd + 13) > 0.35, g = 0.5 + 0.32 * noise(a * 7 + u * T * 2.2, sd + 4) + (rnd(i * 41 + (j % M) * 7 + sd) - 0.5) * 0.3; col.setRGB(g * 0.98, g * 0.97, g * 0.95); if (hot > 0) col.lerp(c2.set(crack ? '#ff5a14' : '#3a1c10'), hot); G.set({ color: '#' + col.getHexString(), rough: 1, glow: hot * (crack ? 1.3 : 0.25) }); G.v(Math.cos(a) * q, Math.sin(a) * q + y1 - (u * A) ** 2 * 6, -end - u * A, Math.cos(a), Math.sin(a), -0.15, u, a); } }
    for (let i = 0; i < T; i++) for (let j = 0; j < M; j++) { const a = b2 + i * (M + 1) + j, b = a + M + 1; G.i.push(a, b + 1, b, a, a + 1, b + 1); } for (let k = 0; k < 26; k++) { const a = k * 2.4, d = R1 * 0.74 * Math.sqrt(k / 26), g = Math.floor(130 + 90 * rnd(k + sd)).toString(16); G.set({ color: A < 0.0022 && k % 3 ? '#ff6a1c' : `#${g}${g}${g}`, rough: 1, glow: A < 0.0022 && k % 3 ? 1.2 : 0 }).sphere(Math.cos(a) * d, Math.sin(a) * d + y1 - A * A * 6, -end - A + 0.0004, R1 * 0.2, 5, 0.8); }
  }
  return G.build();
}
