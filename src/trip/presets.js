import { EFFECTS, defaults } from './effects.js';

const fx = (spec) => {
  const out = {};
  for (const e of EFFECTS) out[e.id] = defaults(e.id);
  for (const [id, v] of Object.entries(spec)) Object.assign(out[id], { on: true }, typeof v === 'number' ? { intensity: v } : v);
  return out;
};
const preset = (id, name, about, spec) => ({ id, name, about, builtin: true, effects: fx(spec) });

export const BUILTIN = [
  preset('mushroom', 'Mushroom dream', 'Slow organic breathing, flowing surfaces, earthy color', {
    breathe: { intensity: 0.55, speed: 0.8 }, morph: { intensity: 0.6, speed: 0.7 }, ripple: { intensity: 0.22, speed: 0.5, scale: 0.8 },
    breathetex: { intensity: 0.7, speed: 0.8 }, flow: { intensity: 0.45, speed: 0.7 },
    veins: { intensity: 1.1, palette: 'mycelium', speed: 0.7, blend: 1 }, cells: { intensity: 0.45, palette: 'mycelium', scale: 2.2, blend: 0 }, biolum: { intensity: 0.7, palette: 'reef' },
    vibrance: { intensity: 0.45, speed: 0.4 }, ooze: { intensity: 0.12, speed: 0.6, frequency: 0.6 }, saturation: { intensity: 0.25, speed: 0.5 },
  }),
  preset('lsd', 'LSD trip', 'Electric color, recursive patterns, mirrors and trails', {
    breathe: { intensity: 0.5, speed: 1.3 }, wallpulse: { intensity: 0.6 }, ripple: { intensity: 0.4 }, fractal: { intensity: 0.65, palette: 'spectrum', blend: 2 },
    mandala: { intensity: 0.7, palette: 'blotter', scale: 1.3, blend: 1 }, sacred: { intensity: 0.45, palette: 'neon', blend: 2 }, kaleido: { intensity: 0.22, speed: 0.5, style: 1 },
    vibrance: { intensity: 0.9 }, huecycle: { intensity: 0.5, speed: 0.5 }, aberration: { intensity: 0.5 }, trails: { intensity: 0.35 }, echoes: { intensity: 0.15 }, breathetex: { intensity: 0.8 },
  }),
  preset('dmt', 'DMT dimension', 'The city folds into fractal architecture', {
    fold: { intensity: 0.75, speed: 0.6 }, twist: { intensity: 0.8 }, fractal: { intensity: 1, palette: 'temple', scale: 1.4 }, impossible: { intensity: 0.7, palette: 'temple', blend: 2 }, recursion: { intensity: 0.75, palette: 'neon', blend: 1 },
    lattice: { intensity: 0.5, palette: 'aurora', blend: 1 }, outline: { intensity: 0.45, palette: 'neon' }, kaleido: { intensity: 0.35, speed: 0.7, style: 1 }, droste: { intensity: 0.12, style: 1 }, feedback: { intensity: 0.3, palette: 'temple' }, vibrance: { intensity: 0.8 }, impshadow: 0.7,
  }),
  preset('liquid', 'Liquid city', 'Buildings, roads and cars melt and run together', {
    melt: { intensity: 0.8 }, liquid: { intensity: 0.8 }, ripple: { intensity: 0.4 }, morphobj: { intensity: 0.7 }, morph: { intensity: 0.4 }, flow: { intensity: 1 }, breathetex: { intensity: 0.9 },
    ooze: { intensity: 0.5 }, rainbow: { intensity: 0.4, palette: 'oilslick', blend: 6, frequency: 1.6 }, vibrance: { intensity: 0.5 }, slowmo: { intensity: 0.35 },
  }),
  preset('neon', 'Neon nightmare', 'Glowing edges, split color, a hostile future', {
    outline: { intensity: 1.1, palette: 'neon' }, rgbsplit: { intensity: 0.6, style: 2 }, aberration: { intensity: 0.8 }, weave: { intensity: 0.5, palette: 'neon', blend: 1 }, pulse: { intensity: 0.9, palette: 'neon', blend: 1 },
    lean: { intensity: 0.35 }, wallpulse: { intensity: 0.8, speed: 1.8 }, trails: { intensity: 0.7, palette: 'neon' }, vibrance: { intensity: 1 }, invert: { intensity: 0.12, style: 1 }, radial: { intensity: 0.2 }, layers: { intensity: 0.4, palette: 'neon', blend: 1 },
  }),
  preset('dream', 'Dream state', 'Soft focus, floating things, wrong distances', {
    floating: { intensity: 0.8, speed: 0.6 }, horizon: { intensity: 0.5, speed: 0.5 }, scale: { intensity: 0.25, speed: 0.5 }, depthpulse: { intensity: 0.5, speed: 0.6 }, impshadow: { intensity: 0.5, speed: 0.6 }, ooze: { intensity: 0.15, speed: 0.5, frequency: 0.5 },
    ghost: { intensity: 0.5, speed: 0.5 }, slowmo: { intensity: 0.5 }, biolum: { intensity: 0.8, palette: 'aurora', speed: 0.5, scale: 1.4 }, gradientmap: { intensity: 0.32, palette: 'pastel' }, halo: { intensity: 1, palette: 'pastel' }, flow: { intensity: 0.35, speed: 0.4 }, lean: { intensity: 0.25, speed: 0.4 },
  }),
  preset('custom', 'Custom', 'Your own mix, starting from clear sight', {}),
];
export const blankEffects = () => fx({});
