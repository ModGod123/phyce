import * as THREE from 'three';
import { Geo, L, rng } from '../core/geo.js';
import { cityMaterial, looseMaterial, facadeMaterial, groundMaterial, signMaterial, depthTwin, patch, U } from '../core/materials.js';
import { buildSigns, SIGNS } from '../core/textures.js';

// ── Map layout, in metres. Block centres are at multiples of 100; street centres run at 50 + 100k.
export const PITCH = 100, ROAD = 9.4, SLAB = 40.6, HALF = 450, KERB = 0.15;
export const PARK = { x0: -SLAB, x1: SLAB, z0: -SLAB, z1: 100 + SLAB };
export const roadLines = Array.from({ length: 10 }, (_, i) => -450 + i * 100);
/** Is there a street between junction (ix, iz) and its neighbour along the axis? The park swallows one. */
export const hasRoad = (axis, line, from) => !(axis === 'x' && line === 50 && from === -50);
export const inPark = (x, z, m = 0) => x > PARK.x0 - m && x < PARK.x1 + m && z > PARK.z0 - m && z < PARK.z1 + m;

// Traffic lights: one shared cycle. 0 green, 1 amber, 2 red.
export const CYCLE = 26;
export function signal(axis, t) { let p = t % CYCLE; if (axis === 'x') p = (p + CYCLE / 2) % CYCLE; return p < 9.5 ? 0 : p < 12 ? 1 : 2; }

const GLASS = ['#7fa3a8', '#8aa0b5', '#a59b86', '#6f8f86', '#9aa6ad', '#b09a80'];
const BRICKS = ['#a2573f', '#8a4534', '#b56f50', '#7a4a3e', '#c79a76', '#95604a'];
const STONES = ['#d9cdb6', '#cfc8bb', '#b9b3a6', '#e0d3bd', '#a9a59d'];
const PAINTS = ['#d8c3a0', '#c98f74', '#9fb3a7', '#e6ddca', '#b7a7b0', '#d9a86a', '#8fa3b3'];
const AWN = ['#8f1f2b', '#1f5a4b', '#254a7a', '#c78a1e', '#3a3a3a', '#7a2f5d'];

export function buildCity({ density = 1 } = {}) {
  const R = rng(4177), group = new THREE.Group(), colliders = [], ramps = [], parked = [], interact = [], updates = [];
  const mats = { city: cityMaterial(), loose: looseMaterial(), facade: facadeMaterial(), ground: groundMaterial() };
  const depth = { fixed: depthTwin(), loose: depthTwin({ loose: 1 }) };
  const chunks = []; // static meshes, culled one by one
  const solid = (x, y, z, w, h, d) => colliders.push({ x, y, z, w, h, d });
  const inst = {}; const put = (kind, x, y, z, ry = 0, s = 1, sy = s) => (inst[kind] ||= []).push([x, y, z, ry, s, sy]);
  const signGeo = { p: [], n: [], t: [], i: [] };

  const addStatic = (geo, mat, dep, cast = true) => {
    if (!geo.i.length) return; const m = new THREE.Mesh(geo.build(), mat); m.castShadow = cast; m.receiveShadow = true; m.customDepthMaterial = dep;
    m.geometry.boundingSphere.radius += 6; m.userData.baseRadius = m.geometry.boundingSphere.radius; group.add(m); chunks.push(m); return m;
  };
  function sign(x, y, z, w, h, ry, idx = R.int(0, SIGNS.length - 1)) {
    const c = Math.cos(ry), s = Math.sin(ry), b = signGeo.p.length / 3, u = (idx % 4) / 4, v = 1 - Math.floor(idx / 4) / 8;
    for (const [a, q] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { signGeo.p.push(x + a * w * c, y + q * h, z - a * w * s); signGeo.n.push(s, 0, c); signGeo.t.push(u + (a + .5) / 4 * .998 + .0002, v - (.5 - q) / 8); }
    signGeo.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }

  // ── One building made of stacked tiers. street = sides that face a street.
  function building(F, C, cx, cz, w, d, h, style, { street = 'nsew', podium = 0, shops = false, blank = '' } = {}) {
    const seed = R(), tint = style === 0 ? R.pick(GLASS) : style === 1 ? R.pick(BRICKS) : style === 3 ? R.pick(STONES) : style === 4 ? R.pick(PAINTS) : style === 2 ? R.pick(STONES) : '#9aa0a0';
    const bayW = [1.6, 2.6, 3.2, 3.4, 2.8, 4, 4][style], flr = [3.8, 3.4, 3.5, 3.9, 3.2, 4.4, 4][style], trim = style === 0 ? '#3c4346' : style === 1 ? R.pick(['#cbbfa9', '#5e5146', '#3f4a45']) : tint;
    const tier = (tw, td, y0, th, st, ox = 0, oz = 0) => {
      const sideFac = (len, s2) => { const b = [1.6, 2.6, 3.2, 3.4, 2.8, 4, 4, 4][s2], fh = s2 === 5 ? th : flr; return [s2, seed, len / Math.max(1, Math.round(len / b)), th / Math.max(1, Math.round(th / fh))]; };
      for (const f of 'nsew') { const len = f === 'n' || f === 's' ? tw : td, s2 = blank.includes(f) ? 7 : st === 5 && !street.includes(f) ? 7 : st; F.set({ color: tint, fac: sideFac(len, s2) }).box(cx + ox, y0, cz + oz, tw, th, td, { faces: f, seg: 4 }); }
      const top = y0 + th;
      C.set({ color: '#8d8a85', layer: L.gravel, rough: 0.95 }).box(cx + ox, top - 0.02, cz + oz, tw, 0.02, td, { faces: 't', seg: 6 });
      C.set({ color: trim, layer: style === 0 ? L.metal : L.stone, rough: 0.8 }); const pw = 0.35, ph = style === 0 ? 0.6 : 1;
      for (const [x, z, a, b] of [[0, td / 2 - pw / 2, tw, pw], [0, -td / 2 + pw / 2, tw, pw], [tw / 2 - pw / 2, 0, pw, td - pw * 2], [-tw / 2 + pw / 2, 0, pw, td - pw * 2]]) C.box(cx + ox + x, top, cz + oz + z, a, ph, b, { seg: 4 });
      if (style !== 0) { const o = style === 3 ? 0.55 : 0.32; C.box(cx + ox, top - 0.75, cz + oz, tw + o * 2, 0.5, td + o * 2, { faces: 'nsewtb', seg: 4 }); C.box(cx + ox, top - 0.25, cz + oz, tw + o * 3, 0.22, td + o * 3, { faces: 'nsewtb', seg: 4 }); }
      solid(cx + ox, y0, cz + oz, tw, th, td);
      return top;
    };
    let y = KERB, tw = w, td = d;
    if (shops) {
      y = tier(tw, td, y, 4.6, 5); shopfronts(C, cx, cz, w, d, street);
    } else if (podium) { y = tier(tw, td, y, podium, style === 0 ? 0 : 3); tw *= R.range(0.55, 0.75); td *= R.range(0.55, 0.75); }
    let left = h - y;
    if (h > 55 && style === 3) { const a = left * 0.5; y = tier(tw, td, y, a, style); tw *= 0.76; td *= 0.76; const b = left * 0.32; y = tier(tw, td, y, b, style); tw *= 0.68; td *= 0.68; y = tier(tw, td, y, left * 0.18, style); C.set({ color: '#b8b2a4', layer: L.metal, metal: 0.6, rough: 0.5 }).tube([cx, y, cz], [cx, y + 16, cz], 0.6, 0.05); }
    else if (h > 70 && R() < 0.5) { y = tier(tw, td, y, left * 0.7, style); tw *= 0.8; td *= 0.8; y = tier(tw, td, y, left * 0.3, style); }
    else y = tier(tw, td, y, Math.max(3.4, left), style);
    // Pilasters and a few roof fixtures break up the silhouette.
    if (style === 1 && w > 10) { C.set({ color: tint, layer: L.brick, rough: 0.9 }); for (const s of [-1, 1]) for (const t2 of [-1, 1]) C.box(cx + s * (w / 2 - 0.35), KERB, cz + t2 * (d / 2 - 0.35), 1, y - KERB - 1, 1, { faces: 'nsew', seg: 4 }); }
    const rx = () => cx + R.range(-tw * 0.32, tw * 0.32), rz = () => cz + R.range(-td * 0.32, td * 0.32);
    C.set({ color: '#a9adad', layer: L.metal, metal: 0.4, rough: 0.6 }); for (let k = 0; k < 2 + w * d / 250; k++) C.box(rx(), y, rz(), R.range(1.4, 3), R.range(0.9, 2), R.range(1.2, 2.6));
    if (style !== 0 && h < 50 && R() < 0.45) waterTank(C, rx(), y, rz());
    else if (R() < 0.4) C.set({ color: '#777b7c', layer: L.metal, metal: 0.5 }).tube([rx(), y, rz()], [cx, y + R.range(4, 9), cz], 0.05, 0.03, 5);
    if (h > 80) { C.set({ color: '#ff2a1a', glow: 1.6 }).sphere(cx, y + (style === 3 ? 16.2 : 1.6), cz, 0.35, 6); }
    if (style === 1 && !shops ? R() < 0.7 : style === 1 && R() < 0.5) fireEscape(C, cx, cz, w, d, y, street);
    return y;
  }
  function waterTank(C, x, y, z) {
    C.set({ color: '#5b5048', layer: L.metal, rough: 0.8 }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) C.tube([x + a, y, z + b], [x + a, y + 2.4, z + b], 0.09, 0.09, 5);
    C.set({ color: '#b48a66', layer: L.wood }).tube([x, y + 2.4, z], [x, y + 5.4, z], 1.6, 1.5, 14); C.set({ color: '#6b6058', layer: L.metal }).tube([x, y + 5.4, z], [x, y + 6.7, z], 1.7, 0.05, 14);
  }
  function fireEscape(C, cx, cz, w, d, top, street) {
    const f = street.includes('s') ? 1 : street.includes('n') ? -1 : 0; if (!f) return; const x = cx + R.range(-w * 0.2, w * 0.2), z = cz + f * (d / 2 + 0.65);
    C.set({ color: '#23282a', layer: L.metal, metal: 0.5, rough: 0.7 });
    for (let y = 5.2, k = 0; y < top - 3; y += 3.4, k++) {
      C.box(x, y, z, 5, 0.07, 1.3, { faces: 'nsewtb' }); C.box(x, y + 1, z + f * 0.62, 5, 0.05, 0.05, { faces: 'nsewtb' }); C.box(x, y + 0.5, z + f * 0.62, 5, 0.04, 0.04, { faces: 'nsewtb' });
      for (let i = -2; i <= 2; i++) C.box(x + i * 1.22, y, z + f * 0.62, 0.05, 1, 0.05); if (y + 3.4 < top - 3) { const s = k % 2 ? 1 : -1; C.tube([x - s * 1.7, y, z], [x + s * 1.7, y + 3.4, z], 0.06, 0.06, 4); C.tube([x - s * 1.7, y, z + f * 0.45], [x + s * 1.7, y + 3.4, z + f * 0.45], 0.06, 0.06, 4); }
    }
  }
  function shopfronts(C, cx, cz, w, d, street) {
    for (const f of street) {
      const horiz = f === 'n' || f === 's', len = horiz ? w : d, sg = f === 's' || f === 'e' ? 1 : -1, off = (horiz ? d : w) / 2, n = Math.max(1, Math.round(len / 9)), ry = f === 's' ? 0 : f === 'n' ? Math.PI : f === 'e' ? Math.PI / 2 : -Math.PI / 2;
      for (let k = 0; k < n; k++) {
        const a = (k + 0.5) * (len / n) - len / 2, at = (o, y) => (horiz ? [cx + a, y, cz + sg * (off + o)] : [cx + sg * (off + o), y, cz + a]);
        const [x, , z] = at(0.12, 0); sign(...[x, 4.35, z], Math.min(5.2, len / n - 1), 1.05, ry);
        C.set({ color: '#2a2d2e', layer: L.metal, rough: 0.6 }); horiz ? C.box(x, 3.78, z - sg * 0.02, len / n - 0.6, 1.16, 0.16, { faces: 'nsewtb' }) : C.box(x - sg * 0.02, 3.78, z, 0.16, 1.16, len / n - 0.6, { faces: 'nsewtb' });
        if (R() < 0.55) { // awning
          const c = R.pick(AWN), hw = (len / n) / 2 - 0.6, p = (s, o, y) => { const q = at(o, y); q[horiz ? 0 : 2] += s * hw * (f === 's' || f === 'w' ? 1 : -1); return q; }; C.set({ color: c, layer: L.plaster, rough: 0.9 });
          C.quad(p(-1, 1.6, 2.85), p(1, 1.6, 2.85), p(1, 0.1, 3.6), p(-1, 0.1, 3.6)); C.quad(p(1, 1.6, 2.83), p(-1, 1.6, 2.83), p(-1, 0.1, 3.58), p(1, 0.1, 3.58)); C.quad(p(-1, 1.6, 2.6), p(1, 1.6, 2.6), p(1, 1.6, 2.85), p(-1, 1.6, 2.85));
        }
        if (R() < 0.28) { const i2 = R.int(0, SIGNS.length - 1), [bx, , bz] = at(0.95, 0); sign(bx, 6.4, bz, 1.6, 0.8, ry + Math.PI / 2, i2); sign(bx, 6.4, bz, 1.6, 0.8, ry - Math.PI / 2, i2); }
      }
    }
  }

  function slab(C, x, z, x1, z1, inner = L.paving, tint = '#ffffff') { // raised pavement with kerb
    const cx = (x + x1) / 2, cz = (z + z1) / 2, w = x1 - x, d = z1 - z;
    C.set({ color: tint, layer: inner, rough: 0.9 }).box(cx, 0, cz, w, KERB, d, { faces: 't', seg: 4 });
    C.set({ color: '#c9c7c0', layer: L.stone, rough: 0.85 }).box(cx, -0.05, cz, w + 0.02, KERB + 0.05, d + 0.02, { faces: 'nsew', seg: 4 });
    for (const [a, b, c, e] of [[cx, z1 - 0.1, w, 0.22], [cx, z + 0.1, w, 0.22], [x1 - 0.1, cz, 0.22, d], [x + 0.1, cz, 0.22, d]]) C.box(a, KERB, b, c, 0.012, e, { faces: 't', seg: 4 });
    solid(cx, -0.5, cz, w, 0.5 + KERB, d);
  }
  const patchTop = (C, cx, cz, w, d, layer, color = '#ffffff', y = KERB) => C.set({ color, layer, rough: 0.92 }).box(cx, y - 0.0, cz, w, 0.02, d, { faces: 't', seg: 4 });

  // ── Blocks
  const special = { '1,-1': 'garage', '-1,0': 'gallery', '1,0': 'tower', '-2,1': 'lot', '2,-2': 'lot', '0,-1': 'plaza', '-1,-3': 'green', '3,2': 'green' };
  for (let bi = -4; bi <= 4; bi++) for (let bj = -4; bj <= 4; bj++) {
    if (bi === 0 && bj === 1) continue; // second half of the park
    const F = new Geo(), C = new Geo(), X = bi * 100, Z = bj * 100, kind = special[`${bi},${bj}`], dist = Math.hypot(bi, bj - 0.5);
    if (bi === 0 && bj === 0) park(C);
    else {
      slab(C, X - SLAB, Z - SLAB, X + SLAB, Z + SLAB);
      if (kind === 'garage') garage(C, X, Z);
      else if (kind === 'gallery') gallery(C, F, X, Z);
      else if (kind === 'tower') tower(F, C, X, Z);
      else if (kind === 'lot') lot(C, X, Z);
      else if (kind === 'plaza') plaza(C, X, Z);
      else if (kind === 'green') green(C, X, Z);
      else if (dist < 2.2) downtown(F, C, X, Z);
      else if (bi <= -3 && bj >= 1) industrial(F, C, X, Z);
      else if (dist < 3.6) midtown(F, C, X, Z);
      else rows(F, C, X, Z);
      streetFurniture(X, Z, X - SLAB, Z - SLAB, X + SLAB, Z + SLAB, dist > 2.2 || R() < 0.5);
    }
    addStatic(F, mats.facade, depth.fixed); addStatic(C, mats.city, depth.fixed);
  }

  function downtown(F, C, X, Z) {
    const k = R(); const hgt = () => R.range(55, 150) * (1 - Math.hypot(X, Z - 50) / 700);
    if (k < 0.35) building(F, C, X, Z, 62, 62, hgt() + 20, R.pick([0, 0, 3]), { podium: R.range(9, 15) });
    else if (k < 0.75) { for (const s of [-1, 1]) building(F, C, X + s * 19.5, Z, 31, 64, hgt(), R.pick([0, 2, 3, 0]), { shops: R() < 0.7, street: s < 0 ? 'nsw' : 'nse' }); alley(C, X, Z, 'z'); }
    else for (const s of [-1, 1]) for (const t of [-1, 1]) building(F, C, X + s * 19, Z + t * 19, 30, 30, hgt() * 0.8, R.pick([0, 1, 2, 3]), { shops: true, street: (s < 0 ? 'w' : 'e') + (t < 0 ? 'n' : 's') });
  }
  function midtown(F, C, X, Z) {
    const cols = R.pick([2, 3, 3]), w = 72 / cols;
    for (const t of [-1, 1]) for (let c = 0; c < cols; c++) { const cw = w - (R() < 0.25 ? 3 : 0); building(F, C, X - 36 + w * (c + 0.5), Z + t * 20, cw, 32, R.range(16, 42), R.pick([1, 1, 2, 3, 4]), { shops: R() < 0.8, street: (t < 0 ? 'n' : 's') + (c === 0 ? 'w' : '') + (c === cols - 1 ? 'e' : '') }); }
    alley(C, X, Z, 'x');
  }
  function rows(F, C, X, Z) {
    patchTop(C, X, Z, 70, 32, L.grass, '#e6efd6');
    for (const t of [-1, 1]) for (let c = 0; c < 5; c++) { const h = R.range(9, 15); building(F, C, X - 36 + 14.4 * (c + 0.5), Z + t * 27, 14.4, 18, h, R.pick([1, 1, 4, 4]), { shops: R() < 0.16, street: (t < 0 ? 'n' : 's') + (c === 0 ? 'w' : '') + (c === 4 ? 'e' : ''), blank: '' });
      C.set({ color: '#b9b2a6', layer: L.stone }); for (let k = 0; k < 3; k++) C.box(X - 36 + 14.4 * (c + 0.5) - 3, KERB, Z + t * (36 + 0.3 + (2 - k) * 0.35), 2, 0.2 * (k + 1), 0.7); }
    for (let k = 0; k < 6; k++) put('tree', X + R.range(-30, 30), KERB, Z + R.range(-12, 12), R() * 6, R.range(0.7, 1.1));
  }
  function industrial(F, C, X, Z) {
    patchTop(C, X, Z, 72, 72, L.asphalt, '#ffffff');
    building(F, C, X - 12, Z - 8, 46, 48, R.range(9, 14), 6, { street: 'nsw' }); building(F, C, X + 25, Z + 14, 16, 34, R.range(7, 11), R.pick([6, 1]), {});
    for (let k = 0; k < 3; k++) { const c = R.pick(['#a5432a', '#2f6b7a', '#c08a2a', '#54606a']), x = X + 24 + R.range(-3, 3), z = Z - 14 - k * 5; C.set({ color: c, layer: L.metal, rough: 0.7 }).box(x, KERB, z, 12, 2.6, 2.5); solid(x, KERB, z, 12, 2.6, 2.5); if (R() < 0.5) { C.set({ color: R.pick(['#a5432a', '#7a7f82']), layer: L.metal, rough: 0.7 }).box(x, KERB + 2.6, z, 12, 2.6, 2.5); solid(x, KERB + 2.6, z, 12, 2.6, 2.5); } }
  }
  function alley(C, X, Z, axis) {
    const w = axis === 'x' ? [72, 7] : [7, 72]; patchTop(C, X, Z, w[0], w[1], L.asphalt);
    for (let k = 0; k < 4; k++) { const a = R.range(-28, 28), s = R() < 0.5 ? -1 : 1; axis === 'x' ? put('dumpster', X + a, KERB, Z + s * 2.7, s > 0 ? Math.PI : 0) : put('dumpster', X + s * 2.7, KERB, Z + a, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
    for (let k = 0; k < 6; k++) { const a = R.range(-30, 30), b = R.range(-2.6, 2.6); axis === 'x' ? put('bag', X + a, KERB, Z + b, R() * 6, R.range(0.7, 1.2)) : put('bag', X + b, KERB, Z + a, R() * 6, R.range(0.7, 1.2)); }
  }
  function lot(C, X, Z) {
    patchTop(C, X, Z, 70, 70, L.asphalt); C.set({ color: '#dedcd2', layer: L.smooth, rough: 0.7 });
    for (const z of [-27, -9, 9, 27]) for (let k = -11; k <= 11; k++) { C.box(X + k * 2.8, KERB + 0.022, Z + z, 0.1, 0.006, 5, { faces: 't' }); if (k < 11 && R() < 0.42) parked.push({ x: X + (k + 0.5) * 2.8, z: Z + z, y: KERB, ry: R() < 0.5 ? 0 : Math.PI }); }
    for (const [a, b] of [[-33, -33], [33, -33], [33, 33], [-33, 33]]) put('tree', X + a, KERB, Z + b, R() * 6, 0.8); sign(X + 34, 5.4, Z + 38, 6, 1.5, 0, 31); C.set({ color: '#3a3f41', layer: L.metal }).tube([X + 34, KERB, Z + 37.8], [X + 34, 4.8, Z + 37.8], 0.14);
    for (let k = 0; k < 7; k++) put('cone', X - 8 + k * 2.2, KERB, Z + R.range(-1, 1));
  }
  function plaza(C, X, Z) {
    patchTop(C, X, Z, 74, 74, L.tile, '#cfc6b8'); C.set({ color: '#bdb7ab', layer: L.stone }).tube([X, KERB, Z], [X, 0.75, Z], 9, 9, 40); C.set({ color: '#24505a', rough: 0.04 }).tube([X, 0.76, Z], [X, 0.8, Z], 8.4, 8.4, 40); solid(X, 0, Z, 14, 0.78, 14);
    // Sculpture: a leaning stack of rings
    C.set({ color: '#c9a15a', layer: L.smooth, metal: 1, rough: 0.22 }); for (let k = 0; k < 7; k++) { const r = 3.4 - k * 0.36, y = 2 + k * 1.25, a = k * 0.5; for (let i = 0; i < 20; i++) { const g = (i / 20) * Math.PI * 2, h = ((i + 1) / 20) * Math.PI * 2, P = (q) => [X + Math.cos(q) * r, y + Math.sin(q + a) * r * 0.42, Z + Math.sin(q) * r]; C.tube(P(g), P(h), 0.2, 0.2, 7, false); } } solid(X, 0, Z, 5, 10, 5);
    for (let k = 0; k < 12; k++) { const g = (k / 12) * Math.PI * 2; put('bench', X + Math.cos(g) * 14, KERB, Z + Math.sin(g) * 14, -g + Math.PI / 2); if (k % 2) put('tree', X + Math.cos(g) * 26, KERB, Z + Math.sin(g) * 26, k, 1); }
  }
  function green(C, X, Z) { patchTop(C, X, Z, 72, 72, L.grass, '#ffffff'); patchTop(C, X, Z, 72, 4, L.paving, '#fff', KERB + 0.01); patchTop(C, X, Z, 4, 72, L.paving, '#fff', KERB + 0.012); for (let k = 0; k < 26; k++) { const x = R.range(-33, 33), z = R.range(-33, 33); if (Math.abs(x) > 4 && Math.abs(z) > 4) put('tree', X + x, KERB, Z + z, R() * 6, R.range(0.8, 1.4)); } for (const s of [-1, 1]) for (const t of [-14, 14]) { put('bench', X + t, KERB, Z + s * 3, s > 0 ? Math.PI : 0); } }
  function park(C) {
    slab(C, PARK.x0, PARK.z0, PARK.x1, PARK.z1); const z0 = PARK.z0 + 5, z1 = PARK.z1 - 5; patchTop(C, 0, 50, 71, z1 - z0, L.grass);
    patchTop(C, 0, 50, 5, z1 - z0, L.paving, '#d8c9ae', KERB + 0.01); for (const z of [0, 50, 100]) patchTop(C, 0, z, 71, 4, L.paving, '#d8c9ae', KERB + 0.012 + z * 1e-5);
    // Pond
    C.set({ color: '#a7a39a', layer: L.stone }).tube([18, KERB, 25], [18, 0.4, 25], 12, 12, 40); C.set({ color: '#1d4650', rough: 0.03 }).tube([18, 0.4, 25], [18, 0.42, 25], 11.4, 11.4, 40); solid(18, 0, 25, 17, 0.4, 17);
    // Bandstand
    C.set({ color: '#e9e2d2', layer: L.stone }).tube([-18, KERB, 75], [-18, 0.7, 75], 6, 6, 8); for (let k = 0; k < 8; k++) { const g = (k / 8) * Math.PI * 2; C.set({ color: '#f1ece0' }).tube([-18 + Math.cos(g) * 5.4, 0.7, 75 + Math.sin(g) * 5.4], [-18 + Math.cos(g) * 5.4, 4.2, 75 + Math.sin(g) * 5.4], 0.14); } C.set({ color: '#4c7a6b', layer: L.metal, rough: 0.6 }).tube([-18, 4.2, 75], [-18, 6.6, 75], 6.4, 0.2, 8); solid(-18, 0, 75, 8.4, 0.7, 8.4);
    for (let k = 0; k < 95; k++) { const x = R.range(-34, 34), z = R.range(z0 + 1, z1 - 1); if (Math.abs(x) < 4 || [0, 50, 100].some((q) => Math.abs(z - q) < 3.5) || Math.hypot(x - 18, z - 25) < 14 || Math.hypot(x + 18, z - 75) < 9) continue; put('tree', x, KERB, z, R() * 6, R.range(0.8, 1.6)); solid(x, 0, z, 0.5, 4, 0.5); }
    for (let z = -28; z < 135; z += 16) for (const s of [-1, 1]) { put('bench', s * 3.6, KERB, z, s > 0 ? -Math.PI / 2 : Math.PI / 2); put('parklamp', s * 3.3, KERB, z + 8); }
    streetFurniture(0, 50, PARK.x0, PARK.z0, PARK.x1, PARK.z1, true);
  }
  function garage(C, X, Z) { // four drivable levels joined by ramps on the west side
    const h = 3.4, W = 32, sl = (x0, x1, z0, z1, y) => { C.set({ color: '#cfcdc6', layer: L.plaster, rough: 0.85 }).box(X + (x0 + x1) / 2, y - 0.3, Z + (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, { faces: 'nsewtb', seg: 5 }); solid(X + (x0 + x1) / 2, y - 0.3, Z + (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0); };
    patchTop(C, X, Z, 64, 64, L.asphalt); for (let k = 0; k <= 3; k++) {
      const y = KERB + k * h; if (k) { sl(-23, W, -W, W, y); sl(-W, -23, -W, -13, y); sl(-W, -23, 19, W, y); }
      if (k < 3) { const a = Math.atan2(h, 32), len = Math.hypot(h, 32) + 0.4; ramps.push({ x: X - 27.5, y: y + h / 2 - 0.15, z: Z + 3, w: 9, h: 0.3, d: len, pitch: a }); const q = (s, z, yy) => [X - 27.5 + s * 4.5, yy, Z + z]; C.set({ color: '#b9b7b0', layer: L.plaster, rough: 0.9 }).quad(q(-1, 19, y), q(1, 19, y), q(1, -13, y + h), q(-1, -13, y + h), { seg: 4 }).quad(q(1, 19, y - 0.3), q(-1, 19, y - 0.3), q(-1, -13, y + h - 0.3), q(1, -13, y + h - 0.3), { seg: 4 }); }
      for (const [x, z, w, d] of [[0, W - 0.15, 64, 0.3], [0, -W + 0.15, 64, 0.3], [-W + 0.15, 0, 0.3, 64], ...(k ? [[W - 0.15, 0, 0.3, 64]] : [[W - 0.15, 20, 0.3, 24], [W - 0.15, -20, 0.3, 24]])]) { C.set({ color: '#d8d5cc', layer: L.plaster }).box(X + x, y, Z + z, w, 1.1, d, { seg: 5 }); solid(X + x, y, Z + z, w, 1.1, d); }
      for (const [a, z0, z1] of k ? [[-22.8, -13, 19]] : []) { C.set({ color: '#d8a52a', layer: L.metal, rough: 0.6 }).box(X + a, y, Z + (z0 + z1) / 2, 0.2, 0.9, z1 - z0, { seg: 5 }); solid(X + a, y, Z + (z0 + z1) / 2, 0.2, 0.9, z1 - z0); }
      if (k < 3) for (let i = -2; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = i * 10, z = j * 10; C.set({ color: '#c6c3ba', layer: L.plaster }).box(X + x, y, Z + z, 0.6, h, 0.6, { faces: 'nsew', seg: 3 }); solid(X + x, y, Z + z, 0.6, h, 0.6); if (j < 3) C.set({ color: '#fff3d8', glow: 1.1 }).box(X + x + 5, y + h - 0.38, Z + z + 5, 1.6, 0.06, 0.18, { faces: 'nsewb' }); }
      C.set({ color: '#e8e4d8', rough: 0.7 }); for (let i = -1; i <= 10; i++) for (const z of [-29, 29]) { C.box(X - 8 + i * 2.8, y + 0.022, Z + z, 0.1, 0.006, 5, { faces: 't' }); if (k > 0 && i < 10 && R() < 0.3) parked.push({ x: X - 6.6 + i * 2.8, y, z: Z + z, ry: z > 0 ? 0 : Math.PI }); }
    }
    sign(X + W + 0.2, 3, Z, 7, 1.6, Math.PI / 2, 31);
  }
  function gallery(C, F, X, Z) { // a walk-in hall with a mezzanine
    const w = 58, d = 44, h = 10, t = 0.6, wall = (x, z, ww, dd, y = KERB, hh = h) => { C.set({ color: '#efece4', layer: L.plaster, rough: 0.9 }).box(X + x, y, Z + z, ww, hh, dd, { seg: 3 }); solid(X + x, y, Z + z, ww, hh, dd); };
    patchTop(C, X, Z, 72, 72, L.tile, '#d9d2c4'); patchTop(C, X, Z, w - 1, d - 1, L.wood, '#ffffff', KERB + 0.02);
    for (const s of [-1, 1]) { wall(-17, s * d / 2, w / 2 - 5 + 1, t); wall(17, s * d / 2, w / 2 - 5 + 1, t); wall(0, s * d / 2, 11, t, 4.6, h - 4.45); wall(s * w / 2, 0, t, d); }
    for (const [x, ww] of [[-20, 18], [0, 14], [20, 18]]) { C.set({ color: '#e4e0d6', layer: L.plaster }).box(X + x, KERB + h, Z, ww, 0.4, d + 0.6, { faces: 'nsewtb', seg: 4 }); solid(X + x, KERB + h, Z, ww, 0.4, d); }
    for (const x of [-9, 9]) { C.set({ color: '#cfe6ea', glow: 0.5 }).box(X + x, KERB + h + 0.1, Z, 4, 0.1, d, { faces: 'tb', seg: 4 }); solid(X + x, KERB + h, Z, 4, 0.2, d); }
    for (const x of [-22, -11, 11, 22]) for (const z of [-10, 10]) { C.set({ color: '#f4f1ea', layer: L.plaster }).tube([X + x, KERB, Z + z], [X + x, KERB + h, Z + z], 0.4, 0.4, 14, false); solid(X + x, KERB, Z + z, 0.7, h, 0.7); }
    C.set({ color: '#d8d2c6', layer: L.wood }).box(X + 22.5, 4.2, Z, 12, 0.3, d - 1.2, { faces: 'nsewtb', seg: 3 }); solid(X + 22.5, 4.2, Z, 12, 0.3, d - 1.2); C.set({ color: '#2a2e2f', layer: L.metal }).box(X + 16.6, 4.5, Z - 3, 0.08, 1, d - 8); solid(X + 16.6, 4.5, Z - 3, 0.1, 1, d - 8);
    for (let k = 0; k < 18; k++) { const y = 0.25 * (k + 1); C.set({ color: '#c8bda8', layer: L.wood }).box(X + 16.5 - (17 - k) * 0.42 - 0.2, KERB, Z + 19.6, 0.44, y, 3); solid(X + 16.5 - (17 - k) * 0.42 - 0.2, KERB, Z + 19.6, 0.44, y - 0.02, 3); }
    const art = ['#e4572e', '#17bebb', '#ffc914', '#76b041', '#5b3fa0', '#f4a6c0']; for (let k = 0; k < 10; k++) { const x = -26 + (k % 5) * 5.2, s = k < 5 ? 1 : -1, z = s * (d / 2 - 0.36); C.set({ color: '#1b1b1b' }).box(X + x, 2.2, Z + z, 3.4, 2.6, 0.08, { faces: 'nsewtb' }); for (let q = 0; q < 6; q++) C.set({ color: art[(k + q) % 6], glow: 0.05 }).box(X + x + R.range(-1.1, 1.1), 2.35 + R() * 1.6, Z + z - s * 0.05, R.range(0.3, 1.1), R.range(0.3, 0.8), 0.03 + q * 0.006, { faces: 'nsewtb' }); }
    for (const x of [-18, -6]) { put('bench', X + x, KERB, Z, 0); } for (const [x, z, r] of [[0, 0, 1.5], [6, -9, 1]]) { C.set({ color: '#ddd8cc', layer: L.stone }).box(X + x, KERB, Z + z, 2, 0.9, 2); C.set({ color: '#d9dde0', metal: 1, rough: 0.08 }).sphere(X + x, 1.05 + r, Z + z, r, 26); solid(X + x, KERB, Z + z, 2, 3, 2); }
    sign(X, 6.5, Z + d / 2 + 0.35, 9, 2.2, 0, 10); sign(X, 6.5, Z - d / 2 - 0.35, 9, 2.2, Math.PI, 10);
  }
  function tower(F, C, X, Z) { // the tallest building; its lift goes to an open deck
    building(F, C, X, Z, 58, 58, 17, 3, { street: 'nsew' }); const top = 188, y0 = 17;
    for (const f of 'nsew') F.set({ color: '#93aab0', fac: [0, 0.37, 1.6, (top - y0) / 45] }).box(X, y0, Z, 34, top - y0, 34, { faces: f, seg: 4 }); C.set({ color: '#4a5052', layer: L.metal, metal: 0.6, rough: 0.4 }); for (const a of [-1, 1]) for (const b of [-1, 1]) C.box(X + a * 16.8, y0, Z + b * 16.8, 1.2, top - y0, 1.2, { faces: 'nsew', seg: 4 });
    solid(X, y0, Z, 34, top - y0, 34); C.set({ color: '#cfc6b8', layer: L.tile }).box(X, top - 0.05, Z, 34, 0.05, 34, { faces: 't', seg: 4 }); for (const [x, z, w, d] of [[0, 16.7, 34, 0.3], [0, -16.7, 34, 0.3], [16.7, 0, 0.3, 34], [-16.7, 0, 0.3, 34]]) { C.set({ color: '#d8dcdc', layer: L.metal }).box(X + x, top, Z + z, w, 1.15, d); solid(X + x, top, Z + z, w, 1.15, d); }
    C.set({ color: '#5b6264', layer: L.metal }).box(X, top, Z, 6, 4, 6); solid(X, top, Z, 6, 4, 6); C.set({ color: '#aeb4b5', layer: L.metal, metal: 0.8, rough: 0.3 }).tube([X, top + 4, Z], [X, top + 34, Z], 0.5, 0.06); C.set({ color: '#ff2a1a', glow: 2 }).sphere(X, top + 34, Z, 0.5, 8);
    const kx = X - 30.4; C.set({ color: '#c9a15a', metal: 0.9, rough: 0.25 }).box(kx, KERB, Z, 1, 3.4, 4); C.set({ color: '#ffe9bd', glow: 0.7 }).box(kx - 0.52, KERB + 0.1, Z, 0.04, 2.6, 2.4, { faces: 'w' }); sign(kx - 0.56, 3.15, Z, 2.6, 0.6, -Math.PI / 2, 26); solid(kx, KERB, Z, 1, 3.4, 4);
    C.set({ color: '#ffe9bd', glow: 0.7 }).box(X, top + 0.1, Z + 3.03, 2.2, 2.5, 0.04, { faces: 's' });
    interact.push({ x: kx - 1.6, y: KERB, z: Z, r: 2.4, label: 'Ride the lift to the observation deck', to: [X, top + 0.1, Z + 5] }, { x: X, y: top, z: Z + 4.4, r: 2.2, label: 'Ride the lift down to the street', to: [kx - 2.4, KERB + 0.1, Z] });
  }

  // ── Street furniture around a pavement rectangle
  function streetFurniture(X, Z, x0, z0, x1, z1, trees) {
    const edge = (o) => [x0 + o, z0 + o, x1 - o, z1 - o], [a, b, c, d] = edge(0.9);
    const line = (x, z) => ({ x, z });
    const pts = []; for (let z = z0 + 10; z < z1 - 9; z += 8.7) pts.push([line(a, z), Math.PI / 2], [line(c, z), -Math.PI / 2]); for (let x = x0 + 10; x < x1 - 9; x += 8.7) pts.push([line(x, b), 0], [line(x, d), Math.PI]);
    for (const [p, ry] of pts) {
      const zl = p.z - 100 * Math.floor(p.z / 100 + 0.5), xl = p.x - 100 * Math.floor(p.x / 100 + 0.5), al = Math.abs(ry) === Math.PI / 2 ? zl : xl; if ([-30, 0, 30].some((q) => Math.abs(al - q) < 1.6)) continue;
      const k = R(); if (trees && k < 0.42 * density) { put('tree', p.x, KERB, p.z, R() * 6, R.range(0.75, 1.1)); solid(p.x, 0, p.z, 0.4, 4, 0.4); } else if (k < 0.5) { put('bin', p.x, KERB, p.z, ry); } else if (k < 0.55) { put('hydrant', p.x, KERB, p.z, ry); solid(p.x, 0, p.z, 0.35, 0.8, 0.35); } else if (k < 0.6) put('mailbox', p.x, KERB, p.z, ry); else if (k < 0.66) put('bench', p.x, KERB, p.z, ry); else if (k < 0.72) put('news', p.x, KERB, p.z, ry); else if (k < 0.75) { put('meter', p.x, KERB, p.z, ry); }
    }
  }
  // Streetlights must match the grid the lighting shader uses.
  for (const r of roadLines) for (let b = -4; b <= 4; b++) for (const s of [-30, 0, 30]) for (const sd of [-1, 1]) {
    const k = b * 100 + s; const v = [r + sd * 10.3, k], h = [k, r + sd * 10.3];
    if (Math.abs(v[0]) < 462 && !inPark(v[0], v[1], -2)) { put('lamp', v[0], v[0] > HALF + 9 || v[0] < -HALF - 9 ? 0 : KERB, v[1], sd > 0 ? Math.PI : 0); solid(v[0], 0, v[1], 0.25, 6, 0.25); }
    if (Math.abs(h[1]) < 462 && !inPark(h[0], h[1], -2)) { put('lamp', h[0], Math.abs(h[1]) > HALF + 9 ? 0 : KERB, h[1], sd > 0 ? Math.PI / 2 : -Math.PI / 2); solid(h[0], 0, h[1], 0.25, 6, 0.25); }
  }
  for (const x of roadLines) for (const z of roadLines) {
    if (Math.abs(x) === HALF || Math.abs(z) === HALF) continue; const o = 10.6;
    put('signalZ', x + o, KERB, z + o, 0); put('signalZ', x - o, KERB, z - o, Math.PI); put('signalX', x + o, KERB, z - o, Math.PI / 2); put('signalX', x - o, KERB, z + o, -Math.PI / 2);
    for (const [a, b] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) solid(x + a * o, 0, z + b * o, 0.3, 6, 0.3);
  }
  // Cars along the kerb
  for (const r of roadLines) for (let b = -4; b <= 4; b++) for (const sd of [-1, 1]) for (let s = -29; s <= 29; s += 6.6) {
    if (Math.abs(r) === HALF && Math.sign(r) === sd) continue; const o = r + sd * 8.15, k = b * 100 + s; if (R() < 0.27) if (hasRoad('z', r, k)) parked.push({ x: o, z: k, y: 0, ry: sd > 0 ? 0 : Math.PI }); if (R() < 0.27 && !(r === 50 && b === 0)) parked.push({ x: k, z: o, y: 0, ry: sd > 0 ? -Math.PI / 2 : Math.PI / 2 });
  }

  // ── Ground, sea and far shore
  const gTiles = 10, gs = 944 / gTiles; for (let i = 0; i < gTiles; i++) for (let j = 0; j < gTiles; j++) { const G = new Geo(), x = -472 + gs * (i + 0.5), z = -472 + gs * (j + 0.5); G.box(x, -1, z, gs, 1, gs, { faces: 't', seg: 2.6 }); const m = addStatic(G, mats.ground, depth.fixed, false); m.userData.ground = true; }
  { const W = new Geo().set({ color: '#a8a49a', layer: L.stone }); W.box(0, -6, 0, 944, 6, 944, { faces: 'nsew', seg: 12 }); for (const s of [-1, 1]) { W.set({ color: '#8f9799', layer: L.metal, metal: 0.6, rough: 0.5 }).box(0, 0.55, s * 468, 936, 0.35, 0.1, { faces: 'nsewtb', seg: 6 }).box(s * 468, 0.55, 0, 0.1, 0.35, 936, { faces: 'nsewtb', seg: 6 }); for (let k = -466; k <= 466; k += 6) W.box(k, 0, s * 468, 0.12, 0.9, 0.12).box(s * 468, 0, k, 0.12, 0.9, 0.12); solid(0, -2, s * 469.5, 960, 30, 2); solid(s * 469.5, -2, 0, 2, 30, 960); } addStatic(W, mats.city, depth.fixed, false); }
  { const F = new Geo(); for (let k = 0; k < 150; k++) { const g = (k / 150) * Math.PI * 2 + R() * 0.03, r = R.range(1150, 1500), w = R.range(26, 60), h = R.range(20, 60) + Math.pow(R(), 4) * 190; F.set({ color: R.pick(STONES), fac: [R.pick([0, 1, 2, 3]), R(), 3, 3.6] }).box(Math.cos(g) * r, -4, Math.sin(g) * r, w, h, w * R.range(0.6, 1.2), { faces: 'nsew', seg: 60 }); } addStatic(F, mats.facade, depth.fixed, false); }
  const water = patch(new THREE.MeshStandardMaterial({ color: '#0e2a33', roughness: 0.08, metalness: 0.1 }), { key: 'water', frag: 'vec2 wq = vWorld0.xz; nTex = vec2(vnoise2(wq * .22 + uTime * .7) - vnoise2(wq * .31 - uTime * .5), vnoise2(wq.yx * .25 - uTime * .6) - vnoise2(wq.yx * .37 + uTime * .8)) * .16 + (vec2(vnoise2(wq * .9 + uTime), vnoise2(wq * .9 - uTime)) - .5) * .1;' });
  { const g = new THREE.RingGeometry(460, 4200, 96, 40); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, water); m.position.y = -2.6; m.frustumCulled = false; group.add(m); }

  // ── Instanced props
  const kinds = props(); const instanced = [];
  for (const [kind, list] of Object.entries(inst)) {
    const def = kinds[kind], cells = {}; for (const q of list) (cells[Math.floor((q[0] + 450) / 300) + ',' + Math.floor((q[2] + 450) / 300)] ||= []).push(q);
    for (const part of def) for (const cell of Object.values(cells)) {
      const m = new THREE.InstancedMesh(part.geo, part.mat || (part.fixed ? mats.city : mats.loose), cell.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      cell.forEach((p, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(p[0], p[1], p[2]), q.setFromAxisAngle(up, p[3]), new THREE.Vector3(p[4], p[5], p[4]))));
      m.castShadow = part.cast !== false; m.receiveShadow = true; m.customDepthMaterial = part.depth || (part.fixed ? depth.fixed : depth.loose); m.computeBoundingSphere(); m.boundingSphere.radius += 6; m.userData.baseRadius = m.boundingSphere.radius; group.add(m); instanced.push(m);
    }
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(signGeo.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(signGeo.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(signGeo.t, 2)); g.setIndex(signGeo.i); const m = new THREE.Mesh(g, signMaterial(buildSigns())); m.frustumCulled = false; group.add(m); }

  U.uPark.value.set(PARK.x0 + 1.6, PARK.z0 + 1.6, PARK.x1 - 1.6, PARK.z1 - 1.6);
  return { group, colliders, ramps, parked, interact, mats, depth, chunks, instanced };

  function props() {
    const g = (fn) => { const G = new Geo(); fn(G); return G.build(); }, dark = { color: '#2b3133', layer: L.metal, metal: 0.4, rough: 0.55 };
    const lens = patch(new THREE.MeshStandardMaterial({ roughness: 0.4 }), { key: 'lens', vertHead: 'attribute vec3 aCol; attribute vec4 aMat; varying vec3 vCol; varying vec4 vMat;', begin: 'vCol = aCol; vMat = aMat;', fragHead: 'varying vec3 vCol; varying vec4 vMat; uniform float uSignal;', frag: `float ph = mod(uSignal + (vMat.y > .55 ? ${(CYCLE / 2).toFixed(1)} : 0.), ${CYCLE.toFixed(1)}); float now = ph < 9.5 ? 0. : ph < 12. ? 1. : 2.; float onn = step(abs(now - vMat.z), .4); diffuseColor.rgb = vCol * .12; glowT = vCol * onn * 6.;` });
    const signalGeo = (axis) => { const body = g((G) => { G.set(dark).tube([0, 0, 0], [0, 6.2, 0], 0.11, 0.08).tube([0, 6, 0], [-6.4, 6.3, 0], 0.07, 0.05); for (const [x, y] of [[-6.2, 5.55], [-3, 5.4], [0, 3]]) G.set({ color: '#17191a', layer: L.metal, rough: 0.6 }).box(x, y, 0, 0.4, 1.15, 0.3, { faces: 'nsewtb' }); });
      const lg = g((G) => { for (const [x, y] of [[-6.2, 5.55], [-3, 5.4], [0, 3]]) ['#21ff8a', '#ffb021', '#ff2a1f'].forEach((c, k) => { G.set({ color: c, rough: axis === 'x' ? 0.9 : 0.1, metal: k }).tube([x, y + 0.2 + k * 0.36, 0.14], [x, y + 0.2 + k * 0.36, 0.17], 0.13, 0.13, 12); }); }); return [{ geo: body, fixed: true }, { geo: lg, mat: lens, cast: false, fixed: true }]; };
    // Tree crown: leaf cards around a few soft balls, with normals pointing out so light wraps around it.
    const leafCv = document.createElement('canvas'); leafCv.width = leafCv.height = 256; { const x = leafCv.getContext('2d'), r2 = rng(5); for (let k = 0; k < 130; k++) { const a = r2() * 6.28, d = Math.sqrt(r2()) * 104, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d; x.save(); x.translate(px, py); x.rotate(r2() * 6.28); x.fillStyle = `hsl(${88 + r2() * 26},${34 + r2() * 20}%,${22 + r2() * 20}%)`; x.beginPath(); x.ellipse(0, 0, 13, 6, 0, 0, 7); x.fill(); x.restore(); } }
    const leafTex = new THREE.CanvasTexture(leafCv); leafTex.colorSpace = THREE.SRGBColorSpace; leafTex.anisotropy = 4;
    const sway = 'float sw = position.y * .012 * (1. + uWind * 2.5); transformed.x += sin(uTime * 1.3 + position.y + instanceMatrix[3].x) * sw; transformed.z += cos(uTime * 1.1 + position.x + instanceMatrix[3].z) * sw;';
    const leafMat = patch(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85 }), { key: 'leaf', loose: 1, begin: sway, sss: ['leaf', 'true'], frag: 'float hv = hash21(floor(vWorld0.xz / 6.)); diffuseColor.rgb *= mix(vec3(.75,.9,.6), vec3(1.35,1.15,.7), hv);', glow: 'totalEmissiveRadiance += diffuseColor.rgb * .05 * (1. - uNight);' });
    const leafDepth = depthTwin({ loose: 1, begin: sway, key: 'leaf' }, { map: leafTex, alphaTest: 0.35 });
    const crown = (() => { const r3 = rng(9), p = [], n = [], t = [], idx = [], balls = [[0, 5.4, 0, 2.1], [1.2, 4.5, 0.6, 1.5], [-1.1, 4.7, -0.7, 1.6], [0.2, 6.6, -0.3, 1.4], [-0.3, 4.4, 1.3, 1.3]]; for (const [bx, by, bz, br] of balls) for (let k = 0; k < 22; k++) { const dir = new THREE.Vector3(r3() * 2 - 1, r3() * 1.8 - 0.8, r3() * 2 - 1).normalize(), c = new THREE.Vector3(bx, by, bz).addScaledVector(dir, br * (0.45 + r3() * 0.55)), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r3() * 6, r3() * 6, r3() * 6)), s = 0.75 + r3() * 0.5, b = p.length / 3; for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = new THREE.Vector3(a * s, e * s, 0).applyQuaternion(q).add(c), nn = v.clone().sub(new THREE.Vector3(0, 4.6, 0)).normalize(); p.push(v.x, v.y, v.z); n.push(nn.x, nn.y, nn.z); t.push((a + 1) / 2, (e + 1) / 2); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); G.setIndex(idx); G.computeBoundingSphere(); return G; })();
    return {
      lamp: [{ fixed: true, geo: g((G) => { G.set(dark).tube([0, 0, 0], [0, 0.6, 0], 0.17, 0.12).tube([0, 0.6, 0], [0, 7.6, 0], 0.09, 0.06).tube([0, 7.5, 0], [2.3, 8, 0], 0.05, 0.045).box(2.65, 7.88, 0, 0.9, 0.14, 0.32, { faces: 'nsewtb' }); G.set({ color: '#ffd9a0', glow: 2 }).box(2.7, 7.86, 0, 0.62, 0.03, 0.22, { faces: 'nsewb' }); }) }],
      parklamp: [{ fixed: true, geo: g((G) => { G.set({ ...dark, color: '#1e3a33' }).tube([0, 0, 0], [0, 3.2, 0], 0.07, 0.05); G.set({ color: '#ffdca8', glow: 2 }).sphere(0, 3.45, 0, 0.24, 10); }) }],
      signalZ: signalGeo('z'), signalX: signalGeo('x'),
      tree: [{ geo: g((G) => { G.set({ color: '#ffffff', layer: L.bark, rough: 0.95 }).tube([0, -0.1, 0], [0.1, 2.6, 0], 0.2, 0.13, 8, false).tube([0.1, 2.6, 0], [-0.1, 5.4, -0.1], 0.13, 0.05, 6, false).tube([0.1, 2.5, 0], [1.2, 4.6, 0.6], 0.08, 0.03, 5, false).tube([0.08, 2.4, 0], [-1.1, 4.8, -0.7], 0.08, 0.03, 5, false); G.set({ color: '#5a4b3c', layer: L.bark }).box(0, 0, 0, 1.5, 0.02, 1.5, { faces: 't' }); }) }, { geo: crown, mat: leafMat, depth: leafDepth }],
      bench: [{ geo: g((G) => { G.set({ color: '#b98a5a', layer: L.wood }); for (let k = 0; k < 4; k++) G.box(0, 0.44, -0.18 + k * 0.13, 1.8, 0.04, 0.1, { faces: 'nsewtb' }); for (let k = 0; k < 3; k++) G.box(0, 0.56 + k * 0.14, -0.28 - k * 0.03, 1.8, 0.1, 0.04, { faces: 'nsewtb' }); G.set(dark); for (const s of [-0.75, 0.75]) G.box(s, 0, 0, 0.06, 0.44, 0.5).box(s, 0.44, -0.3, 0.06, 0.48, 0.05); }) }],
      bin: [{ geo: g((G) => { G.set({ ...dark, color: '#1f4a3a' }).tube([0, 0, 0], [0, 0.95, 0], 0.27, 0.31, 14).tube([0, 0.95, 0], [0, 1.05, 0], 0.33, 0.24, 14); }) }],
      hydrant: [{ geo: g((G) => { G.set({ color: '#c23a22', rough: 0.45 }).tube([0, 0, 0], [0, 0.1, 0], 0.2).tube([0, 0.1, 0], [0, 0.62, 0], 0.13, 0.12, 12).sphere(0, 0.64, 0, 0.14, 10).tube([-0.24, 0.45, 0], [0.24, 0.45, 0], 0.06, 0.06, 8).tube([0, 0.72, 0], [0, 0.82, 0], 0.04, 0.04, 6); }) }],
      mailbox: [{ geo: g((G) => { G.set({ color: '#1e4f8f', layer: L.metal, rough: 0.5 }).box(0, 0.25, 0, 0.55, 0.85, 0.5, { faces: 'nsewtb' }).tube([-0.275, 1.1, 0], [0.275, 1.1, 0], 0.25, 0.25, 16); for (const a of [-0.2, 0.2]) G.box(a, 0, 0, 0.06, 0.25, 0.4); }) }],
      news: [{ geo: g((G) => { ['#c0392b', '#d9a21b', '#2f7a6b'].forEach((c, k) => { G.set({ color: c, layer: L.metal, rough: 0.5 }).box(-0.55 + k * 0.55, 0.12, 0, 0.48, 0.95, 0.42, { faces: 'nsewtb' }); G.set({ color: '#101314', rough: 0.1 }).box(-0.55 + k * 0.55, 0.6, 0.215, 0.38, 0.35, 0.01, { faces: 's' }); }); }) }],
      meter: [{ geo: g((G) => { G.set(dark).tube([0, 0, 0], [0, 1.1, 0], 0.035).box(0, 1.1, 0, 0.18, 0.32, 0.12, { faces: 'nsewtb' }); }) }],
      dumpster: [{ geo: g((G) => { G.set({ color: '#2f5d46', layer: L.metal, rough: 0.75 }).box(0, 0.12, 0, 2, 1.1, 1.2, { faces: 'nsewtb' }); G.set({ color: '#1c1f1f', rough: 0.6 }).box(0, 1.22, 0, 2.06, 0.08, 1.26, { faces: 'nsewtb' }); }) }],
      bag: [{ geo: g((G) => { G.set({ color: '#15171a', rough: 0.35 }).sphere(0, 0.25, 0, 0.36, 9, 0.8).sphere(0.05, 0.55, 0, 0.09, 6); }) }],
      cone: [{ geo: g((G) => { G.set({ color: '#ff5a1c', rough: 0.6 }).box(0, 0, 0, 0.42, 0.04, 0.42).tube([0, 0.04, 0], [0, 0.72, 0], 0.15, 0.025, 12); G.set({ color: '#f5f5f0' }).tube([0, 0.34, 0], [0, 0.5, 0], 0.107, 0.078, 12, false); }) }],
    };
  }
}
