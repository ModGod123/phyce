import { carGeometry, wheelGeometry } from './carmesh.js';
import { CARS } from './carspecs.js';
// Builds the close-up model of a vehicle (by name) or a wheel (by number) away from the game, so walking up to one never makes the picture stop.
onmessage = ({ data: key }) => { const move = [], pack = (geo) => { const a = {}; for (const n in geo.attributes) { const { array, itemSize } = geo.attributes[n]; a[n] = [array, itemSize]; move.push(array.buffer); } const i = Uint32Array.from(geo.index.array); move.push(i.buffer); return { a, i }; }; const out = typeof key === 'number' ? { body: pack(wheelGeometry(key, -1)) } : (({ body, glass }) => ({ body: pack(body), glass: pack(glass) }))(carGeometry(CARS[key], -1)); postMessage({ key, ...out }, move); };
