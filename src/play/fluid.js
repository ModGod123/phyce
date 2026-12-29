import * as THREE from 'three';
import { patch } from '../core/materials.js';

export const N = 60, CELL = 0.044, SIZE = N * CELL;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// A fixed unevenness for every surface, so edges creep instead of growing as perfect circles.
const ROUGH = new Float32Array(N * N); { let s = 7; const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296, g = Array.from({ length: 17 * 17 }, r); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / N) * 15, y = (j / N) * 15, a = x | 0, b = y | 0, u = x - a, v = y - b, q = (p, o) => g[(b + o) * 17 + a + p]; ROUGH[j * N + i] = (q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - v) + (q(0, 1) * (1 - u) + q(1, 1) * u) * v + (r() - 0.5) * 0.08; } }
// On a wall some columns run and most hold, which is what splits a splash into rivulets.
const RUNS = Float32Array.from({ length: N }, (_, i) => { const a = Math.sin(i * 1.93 + 0.7) * 0.5 + Math.sin(i * 0.71 + 2) * 0.5; return a > 0.35 ? 0.18 : 1.9; });

/** One square of floor or wall with liquid on it. Thickness is in millimetres. */
export class Sheet {
  constructor() { this.h = new Float32Array(N * N); this.d = new Float32Array(N * N); this.f = new Float32Array(N * N); this.block = new Uint8Array(N * N); this.live = false; }
  /** pull: how strongly gravity drags along the sheet's own "down" (0 on a floor, 1 on a wall). */
  open(at, n, u, v, pull) { this.o = at.clone(); this.n = n.clone(); this.u = u.clone(); this.v = v.clone(); this.pull = pull; this.h.fill(0); this.d.fill(0); this.block.fill(0); this.live = true; this.busy = 1; this.t = 0; this.vol = 0; return this; }
  local(p) { const x = p.x - this.o.x, y = p.y - this.o.y, z = p.z - this.o.z; return [(x * this.u.x + y * this.u.y + z * this.u.z) / CELL + N / 2, (x * this.v.x + y * this.v.y + z * this.v.z) / CELL + N / 2, x * this.n.x + y * this.n.y + z * this.n.z]; }
  has(p, n, edge = 5) { if (!this.live || this.n.dot(n) < 0.96) return false; const [i, j, k] = this.local(p); return Math.abs(k) < 0.05 && i > edge && j > edge && i < N - edge && j < N - edge; }
  /** Adds liquid: ml spread over a soft round patch of radius r metres. */
  pour(p, ml, r = 0.05) { const [ci, cj] = this.local(p), R = Math.max(0.8, r / CELL), a = Math.max(1, Math.floor(ci - R * 2)), b = Math.min(N - 2, Math.ceil(ci + R * 2)), c = Math.max(1, Math.floor(cj - R * 2)), e = Math.min(N - 2, Math.ceil(cj + R * 2)); let sum = 0; for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) { const k = j * N + i; if (!this.block[k]) sum += Math.exp(-((i + 0.5 - ci) ** 2 + (j + 0.5 - cj) ** 2) / (R * R)); } if (!(sum > 0)) return false; const m = ml / (CELL * CELL * 1000) / sum; for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) { const k = j * N + i; if (this.block[k]) continue; const q = m * Math.exp(-((i + 0.5 - ci) ** 2 + (j + 0.5 - cj) ** 2) / (R * R)); if (q < 0.002) continue; this.d[k] *= this.h[k] / (this.h[k] + q * 3); this.h[k] = Math.min(9, this.h[k] + q); } this.vol += ml; this.busy = 1; return true; }
  depth(p) { const [i, j] = this.local(p), a = i | 0, b = j | 0; return a < 0 || b < 0 || a >= N || b >= N ? 0 : this.h[b * N + a] * (this.d[b * N + a] < 0.75 ? 1 : 0); }
  /** One step of a thick liquid finding its level. Flow goes with the cube of depth; a dry edge holds until enough has built up behind it. */
  step(dt, { flow = 1, dry = 75 } = {}) {
    if (!this.live) return false; this.t += dt; const { h, d, f, block } = this, w = N; let moved = 0; if (this.busy > 0) {
      f.fill(0); const side = this.pull ? 0.12 : 1, K = 0.55 * flow, G = this.pull * 2.6 * flow, pin = this.pull ? 0.34 : 1.15, move = (a, b, fall) => { const ha = h[a], hb = h[b]; if (ha < 0.03 && hb < 0.03) return; const s = fall + (ha - hb) * (fall ? 1 : side), up = s > 0 ? a : b, to = s > 0 ? b : a, H = h[up]; if (H < 0.03 || block[to]) return; const hold = (pin * (this.pull ? RUNS[to % N] * (0.6 + 0.8 * ROUGH[to]) : 0.6 + 0.85 * ROUGH[to])) / Math.sqrt(flow); if (h[to] < 0.05 && H < hold) return; const thick = 1 - 0.96 * d[up], q = Math.min(H * 0.2, Math.abs(s) * 0.22, K * H * H * H * Math.abs(s) * thick * dt * 3 + (fall ? G * H * H * thick * dt * 1.6 : 0)); if (q < 1e-5) return; f[up] -= q; f[to] += q; moved += q; };
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * w + i; if (i < N - 2) move(k, k + 1, 0); if (j < N - 2) move(k + w, k, G ? 1.4 * this.pull * h[k + w] : 0); }
      const film = this.pull ? 0.09 : 0.05; for (let k = 0; k < h.length; k++) if (f[k]) { const was = h[k]; h[k] = Math.max(was > film ? film : 0, was + f[k]); if (f[k] > 0) d[k] *= was / (was + f[k]); } this.busy = moved > 0.02 ? 1 : this.busy - dt * 0.7;
    }
    const e = dt / dry; for (let k = 0; k < h.length; k++) if (h[k] > 0) d[k] = Math.min(1, d[k] + e / (0.35 + h[k] * 0.55)); return moved > 0.02;
  }
}

/** Every wet patch near the player, drawn in one go from a stack of depth maps. */
export class Fluid {
  constructor(scene, renderer, ray, count = 12) {
    this.ray = ray; this.sheets = Array.from({ length: count }, () => new Sheet()); this.data = new Float32Array(N * N * 4 * count); const t = (this.tex = new THREE.DataArrayTexture(this.data, N, N, count)); t.format = THREE.RGBAFormat; t.type = THREE.FloatType; t.minFilter = t.magFilter = renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true;
    const g = new THREE.PlaneGeometry(SIZE, SIZE); this.aL = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); g.setAttribute('aL', this.aL); const m = (this.mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), { key: 'film', uniforms: { uFilm: { value: t } }, vertHead: 'attribute vec2 aL; varying vec2 vL, vQ;', begin: 'vQ = uv; vL = aL;', fragHead: 'varying vec2 vL, vQ; precision highp sampler2DArray; uniform sampler2DArray uFilm;', frag: /* glsl */`
      { vec2 wob = (vec2(vnoise2(vQ * 95. + vL.x * 9.), vnoise2(vQ * 95. + 31. + vL.x * 9.)) - .5) * .006; vec2 q = vQ + wob; float px = ${(1 / N).toFixed(6)}; vec4 s = vec4(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(uFilm, vec3(q + vec2(i, j) * px * .85, vL.x)) * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.) / 16.; float hh = s.r, dr = s.g / max(.35, min(1., hh * 2.)); dr = min(dr, 1.); float edge = mix(.3, .1, step(hh, .02)) * .8; vec4 mid = texture(uFilm, vec3(q, vL.x)); edge = min(edge, .05 + mid.r * .45); if (hh < edge) discard; float gx = texture(uFilm, vec3(q + vec2(px, 0.), vL.x)).r - texture(uFilm, vec3(q - vec2(px, 0.), vL.x)).r, gy = texture(uFilm, vec3(q + vec2(0., px), vL.x)).r - texture(uFilm, vec3(q - vec2(0., px), vL.x)).r;
        float body = smoothstep(edge, 1., hh); vec3 thin = diffuseColor.rgb * vec3(1.9, 1.5, 1.4), deep = diffuseColor.rgb * vec3(.95, .7, .7); vec3 wetC = mix(thin, deep, 1. - exp(-hh * 1.1)); vec3 dryC = diffuseColor.rgb * vec3(.62, .55, .5) * (.75 + .5 * vnoise2(vQ * 260.)); float rim = smoothstep(.3, .08, hh) * dr; diffuseColor.rgb = mix(wetC, dryC, dr * .85) * (1. - .35 * rim);
        roughT = mix(.045, .62, dr * dr) + .1 * (1. - body); nTex = -vec2(gx, gy) * mix(.42, .12, dr) + (vec2(vnoise2(vQ * 210.), vnoise2(vQ * 210. + 9.)) - .5) * .25 * dr; float fade = vL.y; if (fade < .999 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > fade) discard; }` }), count)); m.frustumCulled = false; m.receiveShadow = true; m.count = count; const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let k = 0; k < count; k++) { m.setMatrixAt(k, M); m.setColorAt(k, new THREE.Color('#420303')); } scene.add(m); this.acc = 0;
  }
  /** Finds the sheet covering a point, or lays a new one there when `make` is set. */
  at(p, n, make, tint) {
    for (const s of this.sheets) if (s.has(p, n)) return s; if (!make) return null; let s = this.sheets.find((q) => !q.live); if (!s) s = this.sheets.reduce((a, b) => (a.t > b.t ? a : b)); const floor = n.y > 0.7, u = floor ? V(1, 0, 0) : V(0, 1, 0).cross(n).normalize(), v = floor ? V(0, 0, 1).addScaledVector(n, -n.z).normalize() : V().crossVectors(n, u).normalize(); if (floor) u.crossVectors(v, n).normalize(); const o = floor ? p.clone() : p.clone().addScaledVector(v, -SIZE * 0.28); s.open(o, n, u, v, floor ? 0 : 1);
    // Nothing flows where the surface isn't: over a kerb, past a corner, through a doorway.
    const G = 12; for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) { const q = o.clone().addScaledVector(u, ((a + 0.5) / G - 0.5) * SIZE).addScaledVector(v, ((b + 0.5) / G - 0.5) * SIZE), hit = this.ray(q.clone().addScaledVector(n, 0.25), n.clone().negate(), 0.5); if (hit && Math.abs(hit.t - 0.25) < 0.035) continue; for (let j = Math.floor((b * N) / G); j < ((b + 1) * N) / G; j++) for (let i = Math.floor((a * N) / G); i < ((a + 1) * N) / G; i++) s.block[j * N + i] = 1; }
    const k = this.sheets.indexOf(s); this.mesh.setMatrixAt(k, new THREE.Matrix4().makeBasis(u, v, V().crossVectors(u, v)).setPosition(o.clone().addScaledVector(n, 0.006 + k * 0.0004))); this.mesh.setColorAt(k, tint); this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true; s.dirty = true; return s;
  }
  pour(p, n, ml, r, tint, make = true) { const s = this.at(p, n, make, tint); if (!s) return false; s.dirty = true; return s.pour(p, ml, r); }
  depth(p, n = V(0, 1, 0)) { const s = this.sheets.find((q) => q.has(p, n, 1)); return s ? s.depth(p) : 0; }
  clear() { for (const s of this.sheets) s.live = false; const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let k = 0; k < this.sheets.length; k++) this.mesh.setMatrixAt(k, M); this.mesh.instanceMatrix.needsUpdate = true; }
  update(dt, cfg) {
    this.acc = Math.min(this.acc + dt, 0.1); let n = 0; while (this.acc >= 1 / 30 && n < 3) { this.acc -= 1 / 30; n++; } if (!n) return; this.sheets.forEach((s, k) => { if (!s.live) return; for (let i = 0; i < n; i++) if (s.step(1 / 30, cfg)) s.dirty = true; const fade = Math.max(0, Math.min(1, (cfg.last * 1.6 + 6 - s.t) / 6)); if (fade <= 0) { s.live = false; this.mesh.setMatrixAt(k, new THREE.Matrix4().makeScale(0, 0, 0)); this.mesh.instanceMatrix.needsUpdate = true; return; } this.aL.setXY(k, k, fade); s.wait = (s.wait || 0) - n; if (s.dirty || s.wait < 0) { s.wait = 45; s.dirty = false; const o = k * N * N * 4, D = this.data; for (let i = 0; i < N * N; i++) { D[o + i * 4] = s.h[i]; D[o + i * 4 + 1] = s.d[i]; } this.tex.addLayerUpdate(k); this.tex.needsUpdate = true; } }); this.aL.needsUpdate = true;
  }
}
