// What the hands do in a reload, as plain numbers over its length (r runs from 0 to 1).
const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** Eases through [time, value] pairs. */
const path = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * sm((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k[k.length - 1][1]; };
/** When things happen: the empty one leaves, the new one goes home, a slap on the bottom of it, and the action. */
export const WHEN = { drop: 0.1, out: 0.17, in: 0.58, tap: 0.645, rack: 0.79, open: 0.06, spill: 0.21, close: 0.8 };
/** An empty magazine falls out by itself. One with rounds left in it is kept, so a hand has to take it. */
export const drops = (d, dry) => dry && !!d.port && d.act !== 'none';
/**
 * u: how far the magazine is out of the well, 1 being just clear of it. w: how far on from there to the pouch.
 * hand: 0 while the off hand is still on the gun, 1 once it is on the magazine. show: whether there is a magazine to see.
 */
export function swap(r, { drop = false, wheel = false } = {}) {
  const tap = path(r, [[0.595, 0], [0.62, 1], [WHEN.tap, 0]]);
  if (wheel) return { u: path(r, [[0.5, 1], [WHEN.in, 0], [0.63, 0], [0.7, 1]]), w: path(r, [[0.36, 1], [0.49, 0]]), hand: path(r, [[0.24, 0], [0.34, 1], [0.64, 1], [0.74, 0]]), tap: 0, show: r > 0.34 && r < 0.64 };
  if (drop) return { u: path(r, [[0.51, 1], [WHEN.in, 0]]), w: path(r, [[0.32, 1], [0.48, 0]]), hand: path(r, [[0.02, 0], [0.24, 1]]), tap, show: r < WHEN.drop || r > 0.29 };
  return { u: path(r, [[0.15, 0], [0.22, 1], [0.51, 1], [WHEN.in, 0]]), w: path(r, [[0.2, 0], [0.33, 1], [0.37, 1], [0.49, 0]]), hand: path(r, [[0, 0], [0.13, 1]]), tap, show: true };
}
/** Where the hand finds the charging handle: on the left, at the back, or over the top to the right. */
export const handle = (d, box) => (d.act === 'hand' ? null : d.act === 'slide' || d.path === 'crossbow' ? 'slide' : !box ? null : box.min.x < -0.03 ? 'left' : box.max.z > 0.08 ? 'back' : 'right');
export { path };
