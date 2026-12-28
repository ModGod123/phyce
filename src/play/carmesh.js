import * as THREE from 'three';
import { Geo, L } from '../core/geo.js';

const lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Forward is -z, origin on the ground at the middle of the car.
export function carGeometry(s, lod = 0) {
  const G = new Geo(), Gl = new Geo(), hl = s.L / 2, hw = s.W / 2, zf = -s.wb / 2, zr = s.wb / 2, ar = s.r + 0.075;
  // Stations along the body, packed tightly around the wheel arches so they stay round.
  const zs = new Set([-hl, -hl + 0.03, -hl + 0.09, -hl + 0.2, -hl + 0.36, hl - 0.36, hl - 0.2, hl - 0.09, hl - 0.03, hl, s.ws, s.rw]);
  const nA = lod ? 4 : 14; for (const w of [zf, zr]) for (let k = 0; k <= nA; k++) zs.add(w - Math.cos((k / nA) * Math.PI) * ar); for (let k = 1; k < (lod ? 4 : 12); k++) zs.add(-hl + (s.L * k) / (lod ? 4 : 12));
  const st = [...zs].filter((z) => z >= -hl && z <= hl).sort((a, b) => a - b);
  const top = (z) => { const nose = lerp(s.hood - 0.2, s.hood, ss(-hl, -hl + 0.9, z)), tail = lerp(s.deck, s.deck - 0.1, ss(hl - 0.5, hl, z)); return lerp(lerp(nose, s.belt, ss(s.ws - 0.5, s.ws + 0.1, z)), tail, ss(s.rw - 0.1, s.rw + 0.4, z)); };
  const wid = (z) => hw * (1 - 0.15 * Math.pow(ss(-hl + 0.75, -hl, z), 1.5) - 0.1 * Math.pow(ss(hl - 0.55, hl, z), 1.6));
  const bottom = (z) => { let b = s.clear + 0.1 * ss(-hl + 0.4, -hl, z) + 0.14 * ss(hl - 0.5, hl, z); for (const w of [zf, zr]) { const d = Math.abs(z - w); if (d < ar) b = Math.max(b, s.r + Math.sqrt(ar * ar - d * d) * 1.0); } return b; };
  const ring = (z) => {
    const w = wid(z), t = top(z), b = Math.min(bottom(z), t - 0.12), end = Math.max(ss(-hl + 0.12, -hl, z), ss(hl - 0.12, hl, z)), tt = t - 0.1 * end, prof = [[0.955, 0], [0.985, 0.16], [1, 0.42], [0.995, 0.66], [0.972, 0.82], [0.93, 0.93], [0.86, 0.985]];
    const half = prof.map(([a, f]) => [w * a, lerp(b, tt, f)]), crown = 0.035;
    const r = half.map(([x, y]) => [-x, y, z]); for (const q of [0.55, 0, -0.55]) r.push([-w * q, tt + crown * (1 - q * q), z]); for (let k = half.length - 1; k >= 0; k--) r.push([half[k][0], half[k][1], z]); return r;
  };
  G.set({ color: '#ffffff', layer: L.paint, rough: 0.32, metal: 0.25 }); G.loft(st.map(ring), { closed: false, flip: true, skip: lod ? null : (j, i) => i >= 6 && i < 10 && st[j] >= s.ws - 1e-6 && st[j + 1] <= s.rw + 1e-6 }); // the cabin stays open so the interior shows
  // Nose and tail panels
  for (const [z, f] of [[-hl, 1], [hl, -1]]) { const r = ring(z), c = [0, (r[0][1] + top(z)) / 2, z - f * 0.0], b = G.count; G.v(...c, 0, 0, -f, 0, 0); r.forEach((q) => G.v(...q, 0, 0, -f, 0, 0)); for (let i = 0; i < r.length; i++) { const n = (i + 1) % r.length; f > 0 ? G.i.push(b, b + 1 + i, b + 1 + n) : G.i.push(b, b + 1 + n, b + 1 + i); } }
  // Cabin: sloped glass between pillars, and a painted roof
  const by = (z) => top(z) - 0.02, bw = hw * 0.87, rw = hw * (s.box ? 0.84 : 0.7), rh = s.H - 0.06, P = [[-bw, by(s.ws), s.ws], [bw, by(s.ws), s.ws], [bw, by(s.rw), s.rw], [-bw, by(s.rw), s.rw]], Q = [[-rw, rh, s.rf], [rw, rh, s.rf], [rw, rh, s.rr], [-rw, rh, s.rr]];
  const mid = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
  const glassTo = s.box ? -0.75 : 99, sideAt = (sd, z) => { const a = sd < 0 ? P[0] : P[1], b = sd < 0 ? P[3] : P[2], c = sd < 0 ? Q[0] : Q[1], d = sd < 0 ? Q[3] : Q[2], tb = (z - a[2]) / (b[2] - a[2]), tt = Math.min(1, Math.max(0, (z - c[2]) / (d[2] - c[2]))); return [mid(a, b, tb), mid(c, d, tt)]; };
  Gl.set({}); Gl.quad(P[1], P[0], Q[0], Q[1], { seg: lod ? 9 : 0.5 });
  if (!s.box) { Gl.quad(P[3], P[2], Q[2], Q[3], { seg: lod ? 9 : 0.5 }); Gl.quad(P[0], P[3], Q[3], Q[0]); Gl.quad(P[2], P[1], Q[1], Q[2]); }
  else { for (const sd of [-1, 1]) { const [a, c] = sideAt(sd, glassTo), p0 = sd < 0 ? P[0] : P[1], q0 = sd < 0 ? Q[0] : Q[1]; sd < 0 ? Gl.quad(p0, a, c, q0) : Gl.quad(a, p0, q0, c); G.set({ color: '#ffffff', layer: L.paint, rough: 0.4, metal: 0.1 }); const p1 = sd < 0 ? P[3] : P[2], q1 = sd < 0 ? Q[3] : Q[2]; sd < 0 ? G.quad(a, p1, q1, c, { seg: 0.8 }) : G.quad(p1, a, c, q1, { seg: 0.8 }); } G.quad(P[3], P[2], Q[2], Q[3], { seg: 0.8 }); }
  G.set({ color: '#ffffff', layer: L.paint, rough: 0.32, metal: 0.25 }); { const n = lod ? 2 : 7, rows = []; for (let j = 0; j <= n; j++) { const z = lerp(s.rf - 0.02, s.rr + 0.02, j / n), e = Math.sin((j / n) * Math.PI), row = []; for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1; row.push([u * (rw + 0.02), rh + 0.055 * (1 - u * u * u * u) * (0.45 + 0.55 * e), z]); } rows.push(row); } G.loft(rows, { closed: false, flip: true }); }
  if (lod) { G.set({ color: '#0c0d0e', rough: 0.9 }); for (const w of [zf, zr]) for (const x of [-1, 1]) G.tube([x * (hw - 0.24), s.r, w], [x * (hw - 0.02), s.r, w], s.r, s.r, 10); lights(); G.set({ color: '#07090a', rough: 0.2 }).quad(P[0], P[1], P[2], P[3]); return { body: G.build(), glass: Gl.build() }; }
  const pil = (a, b, r = 0.038) => G.tube(a, b, r, r, 6, false); for (let k = 0; k < 4; k++) pil(P[k], Q[k], k < 2 ? 0.035 : 0.05); for (const [a, b] of [[Q[0], Q[3]], [Q[1], Q[2]], [Q[0], Q[1]], [Q[2], Q[3]]]) pil(a, b, 0.036);
  G.set({ color: '#101213', rough: 0.5 }); for (const sd of [-1, 1]) { const zB = s.box ? glassTo : lerp(s.rf, s.rr, 0.5), [a, c] = sideAt(sd, zB); if (!s.bed) pil(a, c, 0.036); }
  // Trim: sill, grille, bumpers, door gaps, handles, mirrors, plates
  const dark = { color: '#0e1011', layer: L.smooth, rough: 0.75 }; G.set(dark).box(0, s.clear - 0.03, 0, s.W * 0.86, 0.06, s.L * 0.9, { faces: 'nsewtb' }); G.box(0, s.clear + 0.02, 0, s.W * 0.82, 0.3, s.L * 0.92, { faces: 'nsewt' });
  for (const w of [zf, zr]) G.box(0, s.r, w, s.W * 0.86, s.r + 0.02, ar * 1.7, { faces: 'nst' });
  G.box(0, s.hood * 0.36, -hl - 0.012, s.W * 0.62, s.hood * 0.2, 0.05, { faces: 'nsewtb' }); G.box(0, s.clear + 0.08, hl + 0.0, s.W * 0.66, 0.16, 0.05, { faces: 'nsewtb' });
  G.set({ color: '#c6cacc', metal: 1, rough: 0.2 }); for (let k = 0; k < 3; k++) G.box(0, s.hood * (0.4 + k * 0.05), -hl - 0.04, s.W * 0.58, 0.012, 0.02, { faces: 'nsewtb' });
  G.set({ color: '#e9e7df', rough: 0.5 }).box(0, s.clear + 0.28, hl + 0.012, 0.5, 0.13, 0.02, { faces: 'nsewtb' }).box(0, s.clear + 0.1, -hl - 0.03, 0.5, 0.12, 0.02, { faces: 'nsewtb' });
  const doorZ = [s.ws + 0.12, s.box || s.bed || s.rr < 0.9 ? s.ws + 1.25 : (s.ws + s.rw) / 2 + 0.05]; if (!s.box && !s.bed && s.rr >= 0.9) doorZ.push(s.rw - 0.22);
  for (const sd of [-1, 1]) { G.set({ color: '#060707', rough: 0.9 }); for (const z of doorZ) for (let k = 0; k < 4; k++) { const y0 = lerp(s.clear + 0.1, top(z) - 0.08, k / 4), y1 = lerp(s.clear + 0.1, top(z) - 0.08, (k + 1) / 4), xw = (y) => wid(z) * (0.99 + 0.012 * Math.sin((y - s.clear) / (top(z) - s.clear) * Math.PI)); G.quad([sd * xw(y0), y0, z + sd * 0.006], [sd * xw(y0), y0, z - sd * 0.006], [sd * xw(y1), y1, z - sd * 0.006], [sd * xw(y1), y1, z + sd * 0.006]); }
    G.set({ color: '#ffffff', layer: L.paint, rough: 0.3, metal: 0.3 }).box(sd * (wid(s.ws) + 0.1), by(s.ws) + 0.03, s.ws + 0.16, 0.17, 0.115, 0.08, { faces: 'nsewtb' }); G.set({ color: '#b9c4c8', metal: 1, rough: 0.05 }).box(sd * (wid(s.ws) + 0.1), by(s.ws) + 0.042, s.ws + 0.203, 0.145, 0.09, 0.008, { faces: 's' });
    G.set({ color: '#c6cacc', metal: 1, rough: 0.25 }); for (const z of doorZ.slice(1)) G.box(sd * wid(z) * 0.998, s.belt - 0.2, z - 0.16, 0.025, 0.03, 0.17, { faces: 'nsewtb' }); }
  // Interior
  G.set({ color: '#26282b', rough: 0.85 }).box(0, s.belt - 0.26, s.ws + 0.42, s.W * 0.8, 0.22, 0.42, { faces: 'nsewtb' }); G.set({ color: '#1a1c1e', rough: 0.9 }).box(0, s.clear + 0.06, (s.ws + s.rw) / 2, s.W * 0.8, 0.06, s.rw - s.ws, { faces: 't' });
  const seat = (x, z) => { G.set({ color: s.cyl === 8 ? '#6b2a22' : '#34373b', layer: L.plaster, rough: 0.9 }).box(x, s.clear + 0.14, z, 0.48, 0.24, 0.5, { faces: 'nsewt' }).box(x, s.clear + 0.36, z + 0.26, 0.48, 0.56, 0.13, { faces: 'nsewt' }).box(x, s.clear + 0.95, z + 0.28, 0.24, 0.17, 0.09, { faces: 'nsewt' }); };
  seat(-0.37, s.seat = s.ws + 1.18); seat(0.37, s.ws + 1.18); if (!s.bed && !s.box && s.rw > 1.5) { seat(-0.37, Math.min(s.rr + 0.1, s.ws + 2.0)); seat(0.37, Math.min(s.rr + 0.1, s.ws + 2.0)); }
  if (s.bed) { G.set({ color: '#17191a', layer: L.metal, rough: 0.8 }).box(0, s.deck + 0.012, (s.rw + hl) / 2 + 0.06, s.W * 0.76, 0.02, hl - s.rw - 0.32, { faces: 't' }); for (const x of [-1, 1]) G.set({ color: '#ffffff', layer: L.paint, rough: 0.32 }).box(x * hw * 0.83, s.deck - 0.05, (s.rw + hl) / 2 + 0.05, 0.12, 0.3, hl - s.rw - 0.1, { faces: 'nsewt' }); G.box(0, s.deck - 0.05, hl - 0.12, s.W * 0.8, 0.3, 0.1, { faces: 'nsewt' }); }
  if (s.cyl === 6 && s.drive === 'rear') G.set({ color: '#ffffff', layer: L.paint, rough: 0.3 }).box(0, s.deck + 0.12, hl - 0.22, s.W * 0.8, 0.035, 0.24, { faces: 'nsewtb' }).box(-0.55, s.deck - 0.02, hl - 0.2, 0.05, 0.15, 0.12).box(0.55, s.deck - 0.02, hl - 0.2, 0.05, 0.15, 0.12);
  if (s.cyl === 8 && !s.bed) for (const x of [-0.18, 0.18]) G.set({ color: '#f2efe6', rough: 0.35 }).box(x, s.hood + 0.018, -1.5, 0.2, 0.02, 1.4, { faces: 't' });
  for (const x of [-0.5, 0.5]) G.set({ color: '#a7abad', metal: 1, rough: 0.25 }).tube([x, s.clear + 0.02, hl - 0.2], [x, s.clear + 0.02, hl + 0.05], 0.04, 0.04, 9);
  lights();
  function lights() {
    const zN = -hl, w = wid(zN), y = s.hood * 0.62; for (const sd of [-1, 1]) {
      G.set({ color: '#fff4dd', rough: 0.1, glow: 2 }).box(sd * w * 0.74, y, zN - 0.015, w * 0.36, s.hood * 0.13, 0.05, { faces: 'nsewtb' });
      G.set({ color: '#ff1a10', rough: 0.15, glow: 3 }).box(sd * wid(hl) * 0.74, s.deck * 0.66, hl + 0.005, w * 0.4, s.deck * 0.12, 0.04, { faces: 'nsewtb' });
      G.set({ color: '#ffffff', rough: 0.15, glow: 4 }).box(sd * wid(hl) * 0.46, s.deck * 0.66, hl + 0.004, 0.1, s.deck * 0.08, 0.04, { faces: 'nsewtb' });
    }
  }
  return { body: G.build(), glass: Gl.build() };
}
export function wheelGeometry() { // unit radius, axis along x
  const G = new Geo(), pr = [[-0.32, 0.72], [-0.34, 0.9], [-0.28, 0.985], [-0.12, 1], [0.12, 1], [0.28, 0.985], [0.34, 0.9], [0.32, 0.72]], rings = [], n = 26;
  for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2; rings.push(pr.map(([x, r]) => [x, Math.cos(a) * r, Math.sin(a) * r])); }
  G.set({ color: '#111213', layer: L.smooth, rough: 0.92 }).loft(rings, { closed: false }); G.set({ color: '#aeb3b6', metal: 1, rough: 0.28 });
  for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; G.tube([s * 0.24, Math.cos(a) * 0.1, Math.sin(a) * 0.1], [s * 0.27, Math.cos(a) * 0.68, Math.sin(a) * 0.68], 0.09, 0.06, 5, false); } G.tube([s * 0.16, 0, 0], [s * 0.3, 0, 0], 0.16, 0.13, 10); for (let k = 0; k < 20; k++) { const a = (k / 20) * 6.2832, b = ((k + 1) / 20) * 6.2832; G.tube([s * 0.28, Math.cos(a) * 0.71, Math.sin(a) * 0.71], [s * 0.28, Math.cos(b) * 0.71, Math.sin(b) * 0.71], 0.045, 0.045, 5, false); } }
  G.set({ color: '#232526', metal: 0.7, rough: 0.5 }).tube([-0.05, 0, 0], [0.05, 0, 0], 0.6, 0.6, 18); return G.build();
}
export function steeringGeometry() { const G = new Geo(), R = 0.185; G.set({ color: '#15171a', rough: 0.6 }); for (let k = 0; k < 22; k++) { const a = (k / 22) * 6.2832, b = ((k + 1) / 22) * 6.2832; G.tube([Math.cos(a) * R, Math.sin(a) * R, 0], [Math.cos(b) * R, Math.sin(b) * R, 0], 0.017, 0.017, 7, false); } for (const a of [Math.PI, 0, -Math.PI / 2]) G.tube([0, 0, 0.0], [Math.cos(a) * R, Math.sin(a) * R, 0], 0.016, 0.013, 5, false); G.tube([0, 0, -0.03], [0, 0, 0.03], 0.05, 0.045, 12).tube([0, 0, -0.35], [0, 0, 0], 0.025, 0.025, 8); return G.build(); }
