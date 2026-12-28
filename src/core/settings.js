import { audioDefaults } from '../audio/audio.js';
import { crashDefaults } from '../play/damage.js';
import { subDefaults } from '../play/items.js';
import { goreDefaults } from '../play/gore.js';
// Every graphics setting, in every preset. Switches are true or false; qualities run from 0 to 3.
const row = (o) => ({ scale: 1, aa: 'fxaa', fx: 1, shadow: true, shadowQ: 1, soft: true, golden: true, sunMove: true, ao: true, ssr: false, ssrQ: 1, sss: true, fog: true, shafts: true, atmo: true, vclouds: true, bloom: true, blur: false, dof: false, dofAmt: 1, aces: true, grade: true, look: 'natural', autoExp: true, vignette: true, ca: false, grain: false, tex: 2, parts: 2, smokeQ: 2, view: 900, detail: 1, crowd: 1, trip: 2, ...o });
export const GFX = {
  potato: row({ scale: 0.5, aa: 'off', fx: 0, shadow: false, shadowQ: 0, soft: false, ao: false, sss: false, fog: false, shafts: false, atmo: false, vclouds: false, bloom: false, autoExp: false, vignette: false, tex: 0, parts: 0, smokeQ: 0, view: 320, detail: 0.4, crowd: 0.35, trip: 0 }),
  low: row({ scale: 0.75, fx: 0, shadowQ: 0, soft: false, ao: false, sss: false, fog: false, shafts: false, atmo: true, vclouds: false, autoExp: false, tex: 1, parts: 1, smokeQ: 1, view: 480, detail: 0.6, crowd: 0.55, trip: 0 }),
  medium: row({ scale: 0.9, shafts: false, tex: 1, parts: 1, smokeQ: 1, view: 700, detail: 0.8, crowd: 0.8, trip: 1 }),
  high: row({ fx: 2, shadowQ: 2, ssr: true, aa: 'max', blur: true }),
  ultra: row({ fx: 3, shadowQ: 3, ssr: true, ssrQ: 3, aa: 'max', blur: true, tex: 3, parts: 3, smokeQ: 3, view: 1300, detail: 1.6, trip: 3 }),
  cinematic: row({ fx: 3, shadowQ: 3, ssr: true, ssrQ: 3, aa: 'max', blur: true, dof: true, ca: true, grain: true, look: 'film', tex: 3, parts: 3, smokeQ: 3, view: 1500, detail: 2, trip: 3 }),
};
export const GFX_NAMES = { potato: 'Potato', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', cinematic: 'Cinematic', custom: 'Custom' };
export const BINDS = {
  forward: ['Move forward / accelerate', 'KeyW'], back: ['Move back / brake and reverse', 'KeyS'], left: ['Move left / steer left', 'KeyA'], right: ['Move right / steer right', 'KeyD'], sprint: ['Sprint', 'ShiftLeft'], jump: ['Jump / handbrake', 'Space'], slow: ['Walk slowly', 'ControlLeft'],
  enter: ['Get in or out, talk, pick up, use lifts', 'KeyF'], camera: ['Switch camera', 'KeyV'], behind: ['Look behind', 'KeyC'], lights: ['Headlights', 'KeyL'], horn: ['Horn', 'KeyH'], shiftUp: ['Shift up', 'KeyE'], shiftDown: ['Shift down', 'KeyQ'], gearbox: ['Automatic / manual gearbox', 'KeyG'], reset: ['Reload / flip car upright', 'KeyR'], garage: ['Garage', 'KeyB'], bag: ['Inventory', 'KeyI'], next: ['Next slot', 'KeyZ'], drop: ['Drop what you hold', 'KeyJ'], dev: ['Dev menu', 'Backquote'],
  panel: ['Hallucination editor', 'Tab'], sober: ['Normal vision on / off', 'KeyN'], random: ['Randomize effects', 'KeyX'], presetNext: ['Next preset', 'Period'], presetPrev: ['Previous preset', 'Comma'], doseUp: ['Stronger', 'BracketRight'], doseDown: ['Weaker', 'BracketLeft'], quick: ['Quick effect bar', 'KeyT'], hud: ['Hide interface', 'KeyU'], music: ['Play / pause music', 'KeyM'],
};
export const settingsDefaults = () => ({ v: 1, gfx: { preset: 'high', ...GFX.high, bloomAmt: 1, saturation: 1, contrast: 1, warmth: 0 }, custom: { ...GFX.high, bloomAmt: 1, saturation: 1, contrast: 1, warmth: 0 }, vsync: true, fpsCap: 0, showFps: false, fullscreen: true, fov: 72, sens: 1, invertY: false, motion: 1, lookSmooth: 0, calm: true, manual: false, units: 'mph', binds: Object.fromEntries(Object.entries(BINDS).map(([k, v]) => [k, v[1]])), audio: audioDefaults(), sandbox: { fight: 0.1, police: true, gangs: true, crash: crashDefaults(), subs: subDefaults(), gore: goreDefaults() }, quick: ['breathe', 'melt', 'fractal', 'kaleido', 'outline', 'trails', 'huecycle', 'fold'], seenNotice: false });
// Fills gaps and drops values of the wrong type, so an old or damaged settings file never breaks the game.
/** Settings a player saved, made safe: unknown choices fall back, and presets always mean what they say today. */
export function loadSettings(raw) { const s = merge(settingsDefaults(), raw), ok = (g) => { if (!['off', 'fxaa', 'msaa2', 'msaa4', 'msaa8', 'max'].includes(g.aa)) g.aa = 'fxaa'; for (const k of ['fx', 'shadowQ', 'ssrQ', 'tex', 'parts', 'smokeQ', 'trip']) g[k] = Math.min(3, Math.max(0, Math.round(g[k]))); g.scale = Math.min(2, Math.max(0.25, g.scale)); g.view = Math.min(1600, Math.max(200, g.view)); }; if (GFX[s.gfx.preset]) Object.assign(s.gfx, GFX[s.gfx.preset]); else s.gfx.preset = 'custom'; ok(s.gfx); ok(s.custom); return s; }
export function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return base;
  for (const k of Object.keys(base)) { const a = base[k], b = over[k]; if (b === undefined || b === null) continue; if (Array.isArray(a)) { if (Array.isArray(b) && b.length === a.length && b.every((x) => typeof x === typeof a[0])) base[k] = b; } else if (a && typeof a === 'object') merge(a, b); else if (typeof a === typeof b && (typeof a !== 'number' || Number.isFinite(b))) base[k] = b; }
  return base;
}
