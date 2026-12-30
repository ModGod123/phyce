import * as THREE from 'three';

// Material layers in the generated texture arrays; 12 to 19 are car interiors, drawn by the shader itself.
export const L = { asphalt: 0, paving: 1, brick: 2, plaster: 3, stone: 4, metal: 5, grass: 6, gravel: 7, wood: 8, smooth: 9, bark: 10, tile: 11, leather: 12, weave: 13, carbon: 14, veneer: 15, grain: 16, carpet: 17, brushed: 18, lacquer: 19, paint: 20 };

const _c = new THREE.Color(), NONE = [0, 0, 0, 0];
// Collects triangles with colour, texture layer, roughness, metalness and glow per vertex, so most of the city shares one material.
export class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.m = []; this.f = []; this.i = []; this.q = []; this.part = null; this.mid = [0, 0.6, 0]; this.set({}); }
  set({ color = '#ffffff', layer = L.smooth, rough = 0.8, metal = 0, glow = 0, fac = [0, 0, 0, 0] }) {
    _c.set(color); this.cur = { c: [_c.r, _c.g, _c.b], m: [layer, rough, metal, glow], f: fac }; return this;
  }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, v) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(u, v);
    const s = this.cur; this.c.push(s.c[0], s.c[1], s.c[2]); this.m.push(s.m[0], s.m[1], s.m[2], s.m[3]); this.f.push(s.f[0], s.f[1], s.f[2], s.f[3]); const q = this.part || NONE; this.q.push(q[0], q[1], q[2], q[3]); if (this.part) this.parts = true;
    return this.count - 1;
  }
  // Bilinear patch a→b (u), a→d (v). seg is the longest allowed edge in metres, so walls can bend smoothly.
  quad(a, b, c, d, { seg = 1e9, uv = null, normal = null, u0 = 0, v0 = 0 } = {}) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const nu = Math.max(1, Math.ceil(w / seg)), nv = Math.max(1, Math.ceil(h / seg));
    if (!normal) {
      const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      normal = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...normal) || 1; normal = normal.map((x) => x / l);
    }
    const base = this.count, uvs = uv || [u0, v0, u0 + w, v0 + h];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, q = [0, 1, 2].map((k) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t);
      this.v(q[0], q[1], q[2], normal[0], normal[1], normal[2], uvs[0] + (uvs[2] - uvs[0]) * s, uvs[1] + (uvs[3] - uvs[1]) * t);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; this.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
    return this;
  }
  // Curved patch from a function (u, v) → point, facing away from this.mid.
  grid(fn, nu, nv, [u0, u1, v0, v1] = [0, 1, 0, 1]) {
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, base = this.count, e = 1e-3, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = (u, v, k = 0) => { const a = sub(fn(u + e, v), fn(u - e, v)), b = sub(fn(u, v + e), fn(u, v - e)), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n); if (l < 1e-12 && k < 6) return nrm(u + (cu - u) * 0.02 * 2 ** k + 1e-4, v + (cv - v) * 0.02 * 2 ** k + 1e-4, k + 1); /* a pinched point has no slope of its own, so take its neighbour's: a zero normal shows as white glare */ if (l < 1e-12) { const q = sub(fn(u, v), this.mid), r = Math.hypot(...q) || 1; return q.map((x) => x / r); } return n.map((x) => x / l); };
    const c = sub(fn(cu, cv), this.mid), m = nrm(cu, cv), s = m[0] * c[0] + m[1] * c[1] + m[2] * c[2] < 0 ? -1 : 1, fwd = (u1 - u0) * (v1 - v0) * s > 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv, q = fn(u, v), n = nrm(u, v); this.v(...q, n[0] * s, n[1] * s, n[2] * s, u, v); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; fwd ? this.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1) : this.i.push(k, k + nu + 2, k + 1, k, k + nu + 1, k + nu + 2); }
    return this;
  }
  // Axis-aligned box given by centre x/z, base y and size. faces: any of n s e w t b.
  box(x, y, z, w, h, d, { faces = 'nsewt', seg = 1e9, rot = 0 } = {}) {
    const X = w / 2, Z = d / 2, cs = Math.cos(rot), sn = Math.sin(rot);
    const P = (a, b, c) => [x + a * cs + c * sn, y + b, z - a * sn + c * cs];
    const o = { seg };
    if (faces.includes('s')) this.quad(P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), o);
    if (faces.includes('n')) this.quad(P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), o);
    if (faces.includes('e')) this.quad(P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), o);
    if (faces.includes('w')) this.quad(P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), o);
    if (faces.includes('t')) this.quad(P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z), o);
    if (faces.includes('b')) this.quad(P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), o);
    return this;
  }
  // Tapered cylinder from point a to point b.
  tube(a, b, r0, r1 = r0, sides = 8, caps = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), ax = B.clone().sub(A), len = ax.length(); ax.normalize();
    const s = Math.abs(ax.y) < 0.99 ? new THREE.Vector3(0, 1, 0).cross(ax).normalize() : new THREE.Vector3(1, 0, 0), t = ax.clone().cross(s);
    const base = this.count;
    for (let i = 0; i <= sides; i++) {
      const g = (i / sides) * Math.PI * 2, n = s.clone().multiplyScalar(Math.cos(g)).addScaledVector(t, Math.sin(g));
      for (const [c, r, v] of [[A, r0, 0], [B, r1, len]]) this.v(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r, n.x, n.y, n.z, (i / sides) * Math.PI * 2 * r0, v);
    }
    for (let i = 0; i < sides; i++) { const k = base + i * 2; this.i.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    if (caps) for (const [c, r, sg] of [[A, r0, -1], [B, r1, 1]]) {
      if (r < 1e-4) continue;
      const m = this.v(c.x, c.y, c.z, ax.x * sg, ax.y * sg, ax.z * sg, 0, 0);
      for (let i = 0; i <= sides; i++) { const g = (i / sides) * Math.PI * 2, n = s.clone().multiplyScalar(Math.cos(g) * r).addScaledVector(t, Math.sin(g) * r); this.v(c.x + n.x, c.y + n.y, c.z + n.z, ax.x * sg, ax.y * sg, ax.z * sg, Math.cos(g) * r, Math.sin(g) * r); }
      for (let i = 0; i < sides; i++) sg > 0 ? this.i.push(m, m + 1 + i, m + 2 + i) : this.i.push(m, m + 2 + i, m + 1 + i);
    }
    return this;
  }
  // Rings of points joined into a smooth skin; used for car bodies and people.
  loft(rings, { closed = true, flip = false, capStart = false, capEnd = false, skip = null, tag = null } = {}) {
    const g = new THREE.BufferGeometry(), pos = [], idx = [], n = rings[0].length;
    for (const r of rings) for (const q of r) pos.push(...q);
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < (closed ? n : n - 1); i++) {
      if (skip?.(j, i)) continue;
      const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, d = b + n;
      flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
    }
    const cap = (j, rev) => { for (let i = 1; i < n - 1; i++) { const a = j * n; (rev !== flip) ? idx.push(a, a + i + 1, a + i) : idx.push(a, a + i, a + i + 1); } };
    if (capStart) cap(0, true); if (capEnd) cap(rings.length - 1, false);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const nn = g.attributes.normal.array, base = this.count;
    for (let k = 0; k < pos.length / 3; k++) this.v(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], nn[k * 3], nn[k * 3 + 1], nn[k * 3 + 2], pos[k * 3 + 2], pos[k * 3 + 1]);
    if (!tag) { for (const k of idx) this.i.push(base + k); return this; }
    // tag(centre) names the part each triangle belongs to; shared corners are copied so parts can come apart.
    const own = new Map(), was = this.part, copy = (k, t) => { const id = t[0] + ':' + k; if (!own.has(id)) { this.part = t; own.set(id, this.v(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], nn[k * 3], nn[k * 3 + 1], nn[k * 3 + 2], pos[k * 3 + 2], pos[k * 3 + 1])); } return own.get(id); };
    for (let k = 0; k < idx.length; k += 3) { const t = [idx[k], idx[k + 1], idx[k + 2]], c = [0, 1, 2].map((a) => (pos[t[0] * 3 + a] + pos[t[1] * 3 + a] + pos[t[2] * 3 + a]) / 3), g2 = tag(c); this.i.push(...t.map((q) => copy(q, g2))); }
    this.part = was; return this;
  }
  sphere(x, y, z, r, seg = 10, sy = 1) {
    const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), P = g.attributes.position, N = g.attributes.normal, b = this.count;
    for (let k = 0; k < P.count; k++) this.v(x + P.getX(k), y + P.getY(k) * sy, z + P.getZ(k), N.getX(k), N.getY(k), N.getZ(k), P.getX(k), P.getY(k));
    for (const k of g.index.array) this.i.push(b + k); return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.t, 2));
    g.setAttribute('aCol', F(this.c, 3)); g.setAttribute('aMat', F(this.m, 4)); if (this.f.some((x) => x)) g.setAttribute('aFac', F(this.f, 4));
    if (this.parts) g.setAttribute('aPart', F(this.q, 4));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
// Small repeatable random generator: the same seed always builds the same city.
export function rng(seed) { let s = seed >>> 0; const f = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (a, b) => a + f() * (b - a); f.pick = (a) => a[Math.floor(f() * a.length)]; f.int = (a, b) => Math.floor(f.range(a, b + 1)); return f; }
