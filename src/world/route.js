import { roadLines, hasRoad, HALF } from './layout.js';

const N = roadLines.length, id = (i, j) => j * N + i, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), at = (k) => ({ x: roadLines[k % N], z: roadLines[Math.floor(k / N)] });
const near = (v) => clamp(Math.round((v + HALF) / 100), 0, N - 1), LINKS = Array.from({ length: N * N }, (_, k) => { const i = k % N, j = Math.floor(k / N), o = []; if (hasRoad('x', roadLines[j], roadLines[i])) o.push(id(i + 1, j)); if (i && hasRoad('x', roadLines[j], roadLines[i - 1])) o.push(id(i - 1, j)); if (hasRoad('z', roadLines[i], roadLines[j])) o.push(id(i, j + 1)); if (j && hasRoad('z', roadLines[i], roadLines[j - 1])) o.push(id(i, j - 1)); return o; });

/** The closest point on any street, with the junctions at both ends of that stretch. */
export function snapToRoad(p) {
  let best = null; const seg = (v) => clamp(Math.floor((v + HALF) / 100), 0, N - 2);
  for (const di of [0, -1, 1]) { const i = clamp(near(p.x) + di, 0, N - 1), s = seg(p.z), j = clamp(near(p.z) + di, 0, N - 1), t = seg(p.x);
    if (hasRoad('z', roadLines[i], roadLines[s])) { const q = { x: roadLines[i], z: clamp(p.z, -HALF, HALF), ends: [id(i, s), id(i, s + 1)] }; q.d = Math.hypot(q.x - p.x, q.z - p.z); if (!best || q.d < best.d) best = q; }
    if (hasRoad('x', roadLines[j], roadLines[t])) { const q = { x: clamp(p.x, -HALF, HALF), z: roadLines[j], ends: [id(t, j), id(t + 1, j)] }; q.d = Math.hypot(q.x - p.x, q.z - p.z); if (!best || q.d < best.d) best = q; } }
  return best;
}
/** Shortest way along the streets between two points: a list of corners and its length in metres. `heading` avoids starting with a U-turn. */
export function findRoute(from, to, heading = null) {
  const A = snapToRoad(from), B = snapToRoad(to), D = new Float64Array(N * N).fill(Infinity), prev = new Int16Array(N * N).fill(-1), done = new Uint8Array(N * N), gap = (k, q) => { const p = at(k); return Math.hypot(p.x - q.x, p.z - q.z); };
  const same = A.ends[0] === B.ends[0] && A.ends[1] === B.ends[1]; if (same) { const pts = [{ x: A.x, z: A.z }, { x: B.x, z: B.z }]; return { pts, length: Math.hypot(A.x - B.x, A.z - B.z) }; }
  for (const k of A.ends) { const p = at(k), l = gap(k, A), back = heading && l > 1 && ((p.x - A.x) * heading.x + (p.z - A.z) * heading.z) / l < -0.4 ? 60 : 0; D[k] = l + back; }
  for (;;) { let u = -1, bd = Infinity; for (let k = 0; k < D.length; k++) if (!done[k] && D[k] < bd) { bd = D[k]; u = k; } if (u < 0) break; done[u] = 1; for (const v of LINKS[u]) { const straight = prev[u] < 0 || (at(prev[u]).x === at(v).x || at(prev[u]).z === at(v).z), d = bd + 100 + (straight ? 0 : 9); if (d < D[v]) { D[v] = d; prev[v] = u; } } }
  const end = D[B.ends[0]] + gap(B.ends[0], B) < D[B.ends[1]] + gap(B.ends[1], B) ? B.ends[0] : B.ends[1], back = []; for (let k = end; k >= 0; k = prev[k]) back.unshift(at(k)); const all = [{ x: A.x, z: A.z }, ...back, { x: B.x, z: B.z }], pts = [];
  for (const p of all) { const a = pts.at(-1), b = pts.at(-2); if (a && Math.hypot(a.x - p.x, a.z - p.z) < 0.5) continue; if (b && ((a.x === b.x && a.x === p.x) || (a.z === b.z && a.z === p.z)) && (a.x - b.x) * (p.x - a.x) + (a.z - b.z) * (p.z - a.z) > 0) pts.pop(); pts.push(p); }
  let length = 0; for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); return { pts, length };
}
/** What the driver should do next: how far to the coming corner and which way it goes. */
export function nextTurn(r) { const p = r.pts; if (p.length < 3) return { turn: 'end', far: r.length }; const a = { x: p[1].x - p[0].x, z: p[1].z - p[0].z }, b = { x: p[2].x - p[1].x, z: p[2].z - p[1].z }, c = a.x * b.z - a.z * b.x; return { turn: Math.abs(c) < 1 ? 'back' : c > 0 ? 'right' : 'left', far: Math.hypot(a.x, a.z) }; }
