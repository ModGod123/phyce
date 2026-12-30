// How each thing is taken, as plain numbers over the seconds since you started.
const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, up = (t, a, b) => sm(t / a) * (1 - sm((t - b) / 0.35));
const HOW = { pill: 'pill', fent: 'pill', twocb: 'pill', bars: 'pill', study: 'pill', lsd: 'tab', coke: 'sniff', ketamine: 'sniff', down: 'sniff', nightjar: 'sniff', lean: 'drink', tea: 'drink', beer: 'drink', wine: 'drink', whiskey: 'drink', energy: 'drink', soda: 'drink', nitrous: 'balloon', shrooms: 'bite', brownie: 'bite', gummies: 'pill', sandwich: 'bite', chips: 'bite', mescaline: 'bite', naloxone: 'spray' };
export const how = (id) => HOW[id] || 'pill';
/** hit: when it takes effect. end: when your hand is back. gone: when it has left your hand. sip: when to make the noise of it. */
export const TAKE = {
  pill: { hit: 0.6, end: 1.15, gone: 0.52, sip: [], at: (t) => ({ lift: up(t, 0.42, 0.72), tip: 0.9 * sm((t - 0.36) / 0.16), size: 1 }) },
  tab: { hit: 0.9, end: 1.5, gone: 0.86, sip: [], at: (t) => ({ lift: up(t, 0.62, 1), tip: 0.25 * sm((t - 0.5) / 0.3), size: 1 }) },
  sniff: { hit: 0.62, end: 1.75, gone: 9, sip: [1.05], at: (t) => ({ lift: up(t, 0.45, 1.3), tip: 0.28 * Math.sin(Math.max(0, t - 0.5) * 5.4) * sm(t / 0.5), size: 1 }) },
  spray: { hit: 0.6, end: 1.3, gone: 9, sip: [], at: (t) => ({ lift: up(t, 0.42, 0.85), tip: 0.35, size: 1 }) },
  bite: { hit: 0.45, end: 2.1, gone: 1.68, sip: [1.05, 1.66], at: (t) => ({ lift: Math.max(up(t, 0.38, 0.5), 0.35 + 0.65 * sm((t - 0.72) / 0.28) * (1 - sm((t - 1.1) / 0.25)), t > 1.1 ? 0.35 + 0.65 * sm((t - 1.36) / 0.26) : 0) * sm(t / 0.38) * (1 - sm((t - 1.72) / 0.3)), tip: 0.2, size: t < 0.46 ? 1 : t < 1.06 ? 0.8 : 0.58 }) },
  drink: { hit: 1.05, end: 2.35, gone: 9, sip: [0.72, 1.4], at: (t) => ({ lift: up(t, 0.5, 1.7), tip: (0.35 + 0.75 * sm((t - 0.45) / 1.1)) * sm((t - 0.2) / 0.35), size: 1 }) },
  balloon: { hit: 0.95, end: 3.1, gone: 9, sip: [1.75], at: (t) => ({ lift: up(t, 0.45, 2.6), tip: 0.1, size: 1 - 0.26 * sm((t - 0.5) / 0.45) + 0.14 * sm((t - 1.05) / 0.4) - 0.34 * sm((t - 1.6) / 0.5) + 0.1 * sm((t - 2.2) / 0.3) }) },
};
