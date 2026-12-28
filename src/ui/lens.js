import { PALETTES, sampleStops } from '../trip/palettes.js';
import { EFFECTS } from '../trip/effects.js';

// Draws a preset as seen through a lens: symmetry, ring count and colours come from the effects it really uses.
export function drawLens(cv, effects) {
  const n = 132; cv.width = cv.height = n; const x = cv.getContext('2d'), im = x.createImageData(n, n), on = EFFECTS.filter((e) => effects[e.id]?.on), c0 = on.find((e) => e.uses.includes('c')), col = c0 && effects[c0.id], own = [col?.colorA || '#ff2a7a', col?.colorB || '#19e3ff'], stops = on.length ? PALETTES.find((p) => p.id === (col?.palette || 'pastel'))?.stops || own : ['#dfe4dd', '#cfd6ce'];
  let hash = 7; for (const e of on) for (const ch of e.id) hash = (hash * 31 + ch.charCodeAt(0)) % 9973; const v = (id) => (effects[id]?.on ? effects[id].intensity : 0), sym = 3 + (hash % 6), rings = 1.5 + (hash % 5) * 0.8, wob = 0.25 + v('melt') + v('liquid') + v('ooze') * 0.7 + v('breathe') * 0.5, edge = v('outline') + v('lattice');
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1, w = (j / (n - 1)) * 2 - 1, r = Math.hypot(u, w), a = Math.atan2(w, u); const k = Math.cos(a * sym + r * (hash % 7) * wob), q = r * rings + 0.22 * k + 0.16 * wob * Math.sin(5 * u + 3 * Math.sin(4 * w + hash)); let c = sampleStops(stops, q * 0.5 + hash * 0.01); const band = 0.5 + 0.5 * Math.cos(q * 12.6 + k), s = on.length ? 0.35 + 0.75 * (edge ? Math.pow(band, 3) : band) : 1; const o = (j * n + i) * 4; for (let m = 0; m < 3; m++) im.data[o + m] = c[m] * s; im.data[o + 3] = 255; }
  x.putImageData(im, 0, 0); return cv;
}
