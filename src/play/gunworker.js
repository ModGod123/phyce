import { gunParts } from './gunmesh.js';
// Builds the fine model of a gun away from the game, so that drawing one for the first time never makes the picture stop.
onmessage = ({ data: id }) => { const out = {}, move = []; for (const [k, { geo }] of Object.entries(gunParts(id, true))) { const a = {}; for (const n in geo.attributes) { const { array, itemSize } = geo.attributes[n]; a[n] = [array, itemSize]; move.push(array.buffer); } const i = Uint32Array.from(geo.index.array); move.push(i.buffer); out[k] = { a, i }; } postMessage({ id, out }, move); };
