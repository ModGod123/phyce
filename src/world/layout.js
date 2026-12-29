// Map layout, in metres. Block centres are at multiples of 100; street centres run at 50 + 100k.
export const PITCH = 100, ROAD = 9.4, SLAB = 40.6, KERB = 0.15, REACH = 8, HALF = REACH * 100 + 50;
export const PARK = { x0: -SLAB, x1: SLAB, z0: -SLAB, z1: 100 + SLAB };
export const roadLines = Array.from({ length: REACH * 2 + 2 }, (_, i) => -HALF + i * 100);
/** Is there a street from `from` to `from + 100` along this line? The park swallows one, and nothing runs off the island. */
export const hasRoad = (axis, line, from) => from >= -HALF && from < HALF && !(axis === 'x' && line === 50 && from === -50);
export const inPark = (x, z, m = 0) => x > PARK.x0 - m && x < PARK.x1 + m && z > PARK.z0 - m && z < PARK.z1 + m;
/** The part of town a block belongs to. */
export function district(bi, bj) { const far = Math.max(Math.abs(bi), Math.abs(bj)); if (far <= 4) return Math.hypot(bi, bj - 0.5) < 2.2 ? 'downtown' : bi <= -3 && bj >= 1 ? 'yards' : Math.hypot(bi, bj - 0.5) < 3.6 ? 'midtown' : 'rows'; if (far > 6) return bj <= -7 ? 'beach' : bj >= 7 ? 'farm' : bi >= 7 ? 'harbor' : 'airfield'; return bj <= -5 ? 'strip' : bj >= 5 ? 'suburbs' : bi >= 5 ? 'harbor' : 'flats'; }
