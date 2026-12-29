// Each palette is a looping ramp of colour stops. Index order matters: saved profiles store the id, shaders use the index.
export const PALETTES = [
  { id: 'own', name: 'Your two colors', stops: null },
  { id: 'spectrum', name: 'Spectrum', stops: ['#ff2a4d', '#ffb300', '#3dff6e', '#00c8ff', '#8a3dff'] },
  { id: 'mycelium', name: 'Mycelium', stops: ['#3b1f12', '#c9833a', '#f0d9a6', '#6f9a52', '#1f4a3a'] },
  { id: 'blotter', name: 'Blotter', stops: ['#ff006e', '#ffbe0b', '#06d6a0', '#118ab2', '#f72585'] },
  { id: 'reef', name: 'Reef', stops: ['#003f5c', '#00a6a6', '#7fffd4', '#ff7f6b', '#ffd6a5'] },
  { id: 'aurora', name: 'Aurora', stops: ['#04122e', '#00ff9d', '#00b3ff', '#b14dff', '#0a2a4a'] },
  { id: 'neon', name: 'Neon tube', stops: ['#ff00c8', '#00f0ff', '#fff200', '#00ff66', '#ff3b00'] },
  { id: 'molten', name: 'Molten', stops: ['#1a0000', '#b31200', '#ff6a00', '#ffe14d', '#ff2e00'] },
  { id: 'temple', name: 'Temple', stops: ['#ffd23f', '#ee4266', '#540d6e', '#0ead69', '#3bceac'] },
  { id: 'pastel', name: 'Soft focus', stops: ['#ffc8dd', '#bde0fe', '#caffbf', '#fdffb6', '#cdb4db'] },
  { id: 'abyss', name: 'Abyss', stops: ['#000814', '#001d6e', '#0096c7', '#00f5d4', '#3a0ca3'] },
  { id: 'oilslick', name: 'Oil slick', stops: ['#0b0c2a', '#5b2a86', '#00a19d', '#d9a441', '#c2185b'] },
  { id: 'xray', name: 'X-ray', stops: ['#000000', '#5f7a8a', '#ffffff', '#9fd3e6', '#1b2b34'] },
  { id: 'violet', name: 'Violet hour', stops: ['#1a0830', '#5a1fa8', '#a04cff', '#e6b0ff', '#3a1470'] },
  { id: 'lemon', name: 'Lemon light', stops: ['#4a5a00', '#c8d800', '#fff23a', '#fffbc0', '#a8e000'] },
];
export const paletteIndex = (id) => Math.max(0, PALETTES.findIndex((p) => p.id === id));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function sampleStops(stops, t) {
  const n = stops.length, x = (((t % 1) + 1) % 1) * n, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  const a = hex(stops[i % n]), b = hex(stops[(i + 1) % n]);
  return a.map((v, k) => v + (b[k] - v) * s);
}
export function paletteBytes(width = 256) {
  const d = new Uint8Array(width * PALETTES.length * 4);
  PALETTES.forEach((p, row) => {
    for (let x = 0; x < width; x++) {
      const c = p.stops ? sampleStops(p.stops, x / width) : [255, 255, 255], o = (row * width + x) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
  });
  return d;
}
