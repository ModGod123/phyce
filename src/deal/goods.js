/** Everything Dealer Mode trades in. All of it is invented for this game. */
export const PRODUCTS = {
  nightjar: { name: 'Nightjar', fair: 22, color: '#4fd0a0', about: 'A black-green leaf that only opens in the dark. People buy it for the quiet.' },
  porch: { name: 'Porchlights', fair: 17, color: '#ffae3a', about: 'Small orange caps that come up under buzzing streetlights. Best picked after dark.' },
  hush: { name: 'Hush', fair: 36, color: '#ff7fa8', about: 'Hard candy pressed with nightjar syrup. One, and the room turns down.' },
};
/** People who buy. `at` is roughly where they wait; they stand by the nearest shopfront. */
export const PEOPLE = [
  { id: 'wren', name: 'Wren', kind: 'f1', at: [-110, -62], likes: 'nightjar', free: true, about: 'Paints signs. Hears them too.', hi: '“The letters hum when I’m tired. Yours stops them.”' },
  { id: 'pell', name: 'Mr. Pell', kind: 'm6', at: [-64, 36], likes: 'nightjar', free: true, about: 'Piano tuner, retired. Mostly.', hi: '“Your grandmother gave me an extra leaf at Christmas. I mention it in passing.”' },
  { id: 'tamsin', name: 'Tamsin', kind: 'f3', at: [-160, 64], likes: 'porch', free: true, about: 'Drives the night tram.', hi: '“Quick, I’ve left forty people on the tram.”' },
  { id: 'ozzie', name: 'Ozzie Lune', kind: 'm3', at: [36, -64], likes: 'nightjar', about: 'Sells telescopes nobody can afford.', hi: '“The sky’s too loud lately. Don’t you find?”' },
  { id: 'bea', name: 'Bea', kind: 'f4', at: [64, 136], likes: 'hush', about: 'Judges cake competitions.', hi: '“I’ll know if you changed the sugar.”' },
  { id: 'grist', name: 'Grist', kind: 'm5', at: [-236, -164], likes: 'porch', about: 'Paints houses the wrong color on purpose.', hi: '“Got the orange ones? My ladder’s been talking.”' },
  { id: 'lark', name: 'The Larks', kind: 'f2', at: [136, -36], likes: 'hush', about: 'One of a pair. The other one never comes.', hi: '“We’ll take it. She says hello.”' },
  { id: 'hollis', name: 'Hollis', kind: 'm1', at: [164, 64], likes: 'nightjar', about: 'Night watchman at an empty building.', hi: '“Nothing happened again. All night, nothing happened.”' },
  { id: 'dove', name: 'Professor Dove', kind: 'm4', at: [36, 236], likes: 'porch', about: 'Gives one lecture, over and over.', hi: '“Purely for the slides, you understand.”' },
  { id: 'mina', name: 'Mina', kind: 'f5', at: [-36, -236], likes: 'hush', about: 'Swims before the sun is up.', hi: '“Two for me. One for the water.”' },
  { id: 'arlo', name: 'Arlo', kind: 'm2', at: [236, -64], likes: 'nightjar', about: 'Learning to be a ventriloquist. Not well.', hi: '“He wants it,” says Arlo, pointing at his own hand.' },
  { id: 'quist', name: 'Mrs. Quist', kind: 'f4', at: [-264, 64], likes: 'hush', about: 'Owns eleven clocks and trusts none.', hi: '“You’re late. Or I’m early. Give it here either way.”' },
];
/** People who sell for you, one to a corner. cut is what they keep; pace is seconds for each sale. */
export const CREW = [
  { id: 'bus', name: 'Bus', kind: 'm2', gang: 0, cut: 0.2, pace: 26, about: 'Used to drive the 14. Knows every stop and everybody on it.' },
  { id: 'cricket', name: 'Cricket', kind: 'f3', gang: 1, cut: 0.25, pace: 20, about: 'Sells umbrellas when it’s dry. People buy them.' },
  { id: 'coat', name: 'Two-Coat', kind: 'g3', gang: 2, cut: 0.3, pace: 17, about: 'Always cold. Has never once been searched properly.' },
  { id: 'pilar', name: 'Miss Pilar', kind: 'f2', gang: 3, cut: 0.25, pace: 15, about: 'Taught half this city to dance. The other half owes her money.' },
];
/** What Nadia brings in the hearse. */
export const SUPPLY = {
  seeds: { name: 'Nightjar seeds', n: 3, price: 15, about: 'Three to a paper, already in soil.' },
  sugar: { name: 'Sugar and color', n: 1, price: 18, about: 'Enough for one pan of Hush.' },
  pot: { name: 'Another pot', price: 70, max: 6, about: 'There is room for six on the bench.' },
  lamp: { name: 'Better lamps', price: 180, max: 1, about: 'Purple ones. Everything grows half as fast again.' },
  drip: { name: 'Drip line', price: 260, max: 1, about: 'The pots water themselves.' },
  blades: { name: 'Odile’s good scissors', price: 140, max: 1, about: 'More leaf left on the leaf. Every batch gives two more.' },
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** What one person thinks a thing is worth: better goods and better friends pay more. */
export const worth = (id, q, rel = 0, liked = false) => PRODUCTS[id].fair * (0.62 + 0.72 * clamp(q)) * (1 + clamp(rel, 0, 100) / 260) * (liked ? 1.12 : 1);
/** How a price goes down. mood, 0 to 1, is how much patience they have today. */
export const verdict = (price, fair, mood = 0.5) => { const r = price / fair; return r <= 0.8 ? { ok: true, say: 'A gift', rel: 5 } : r <= 1.04 ? { ok: true, say: 'Fair', rel: 3 } : r <= 1.06 + mood * 0.22 ? { ok: true, say: 'Steep', rel: -1 } : { ok: false, say: r > 1.6 ? 'An insult' : 'Too much', rel: r > 1.6 ? -8 : -3 }; };
/** What the price tag says before you ask. The middle band is a guess. */
export const smell = (price, fair) => { const r = price / fair; return r <= 0.8 ? 'A gift' : r <= 1.04 ? 'Fair' : r <= 1.28 ? 'Steep. They might walk' : r <= 1.6 ? 'Too much' : 'An insult'; };
/** Puts new goods in with the old: the lot takes on the average quality. */
export const mixIn = (lot, n, q) => { const a = lot?.n || 0; return n <= 0 ? lot || { n: 0, q: 0 } : { n: a + n, q: +(((lot?.q || 0) * a + q * n) / (a + n)).toFixed(3) }; };
/** One pot, dt seconds later. Dry pots nearly stop; care remembers how well it was looked after. */
export const grow = (pot, dt, { lamp = 0, drip = 0 } = {}, T = 150) => { if (!pot?.crop) return pot; if (drip) pot.w = Math.max(pot.w, 0.7); const wet = clamp(pot.w / 0.3), d = Math.min(1 - pot.g, (dt / T) * (0.12 + 0.88 * wet) * (lamp ? 1.5 : 1) * (pot.fast || 1)); if (d > 0) { pot.care = (pot.care * pot.g + wet * d) / (pot.g + d || 1); pot.g += d; } pot.w = Math.max(0, pot.w - dt / 95); return pot; };
/** Leaf cut from a finished pot. */
export const crop = (pot, up = {}) => ({ n: (pot.crop === 'old' ? 7 : 4) + Math.round(pot.care * 2) + (up.blades ? 2 : 0), q: clamp(pot.crop === 'old' ? 0.75 + pot.care * 0.25 : 0.3 + pot.care * 0.5) });
export const RANKS = [[0, 'Nobody'], [12, 'Somebody’s grandchild'], [30, 'The flower person'], [55, 'A name'], [90, 'The name'], [140, 'Weather']];
export const rank = (rep) => RANKS.filter(([n]) => rep >= n).at(-1)[1];
/** Checks a save from disk. */
export const cleanDeal = (s) => {
  const num = (v, d = 0, a = 0, b = 1e7) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), lot = (l) => ({ n: Math.floor(num(l?.n, 0, 0, 9999)), q: num(l?.q, 0, 0, 1) }), o = { v: 1, ch: num(s?.ch) | 0, s: num(s?.s) | 0, done: s?.done && typeof s.done === 'object' ? s.done : {}, money: num(s?.money, 40) | 0, flags: s?.flags && typeof s.flags === 'object' ? s.flags : {}, inv: s?.inv };
  o.pots = (Array.isArray(s?.pots) ? s.pots : [{}, {}]).slice(0, 6).map((p) => (['nightjar', 'old'].includes(p?.crop) ? { crop: p.crop, g: num(p.g, 0, 0, 1), w: num(p.w, 0, 0, 1), care: num(p.care, 0, 0, 1), ...(p.fast ? { fast: num(p.fast, 1, 1, 20) } : {}) } : { crop: null, g: 0, w: 0, care: 0 })); while (o.pots.length < 2) o.pots.push({ crop: null, g: 0, w: 0, care: 0 });
  o.raw = lot(s?.raw); o.goods = Object.fromEntries(Object.keys(PRODUCTS).map((k) => [k, lot(s?.goods?.[k])])); o.seeds = num(s?.seeds) | 0; o.sugar = num(s?.sugar) | 0; o.up = Object.fromEntries(['lamp', 'drip', 'blades', 'press'].map((k) => [k, s?.up?.[k] ? 1 : 0])); o.rep = num(s?.rep); o.heat = num(s?.heat, 0, 0, 3); o.hour = num(s?.hour, 19, 0, 24); o.count = Object.fromEntries(['sold', 'earned', 'cut', 'porch', 'hush', 'made', 'taken', 'picked'].map((k) => [k, num(s?.count?.[k])]));
  o.people = Object.fromEntries(PEOPLE.map((p) => { const q = s?.people?.[p.id]; return [p.id, { known: !!(q?.known ?? false), rel: num(q?.rel, 0, 0, 100), want: PRODUCTS[q?.want?.id] ? { id: q.want.id, n: Math.max(1, num(q.want.n, 1, 1, 9) | 0), mood: num(q.want.mood, 0.5, 0, 1), no: num(q.want.no) | 0, t: num(q.want.t), hold: !!q.want.hold } : null, wait: num(q?.wait, 0, 0, 1e4) }]; }));
  o.crew = Object.fromEntries(CREW.map((c) => { const q = s?.crew?.[c.id]; return [c.id, { on: !!q?.on, stock: Object.fromEntries(Object.keys(PRODUCTS).map((k) => [k, lot(q?.stock?.[k])])), till: num(q?.till) | 0, t: num(q?.t) }]; })); return o;
};
