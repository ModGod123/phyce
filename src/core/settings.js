import { audioDefaults } from '../audio/audio.js';
import { crashDefaults } from '../play/damage.js';
import { subDefaults } from '../play/items.js';
export const GFX = {
  low: { scale: 0.7, msaa: 0, shadows: 1, ao: false, ssr: false, fog: false, bloom: true, blur: false, dof: false, ca: false, grade: true, aces: true, grain: false, shader: 0, trip: 0, crowd: 0.5, draw: 320 },
  medium: { scale: 0.85, msaa: 2, shadows: 2, ao: true, ssr: false, fog: true, bloom: true, blur: false, dof: false, ca: false, grade: true, aces: true, grain: false, shader: 1, trip: 1, crowd: 0.75, draw: 420 },
  high: { scale: 1, msaa: 4, shadows: 2, ao: true, ssr: true, fog: true, bloom: true, blur: true, dof: false, ca: false, grade: true, aces: true, grain: false, shader: 2, trip: 2, crowd: 1, draw: 560 },
  ultra: { scale: 1, msaa: 4, shadows: 3, ao: true, ssr: true, fog: true, bloom: true, blur: true, dof: true, ca: true, grade: true, aces: true, grain: true, shader: 3, trip: 3, crowd: 1, draw: 760 },
};
export const BINDS = {
  forward: ['Move forward / accelerate', 'KeyW'], back: ['Move back / brake and reverse', 'KeyS'], left: ['Move left / steer left', 'KeyA'], right: ['Move right / steer right', 'KeyD'], sprint: ['Sprint', 'ShiftLeft'], jump: ['Jump / handbrake', 'Space'], slow: ['Walk slowly', 'ControlLeft'],
  enter: ['Get in or out, talk, pick up, use lifts', 'KeyF'], camera: ['Switch camera', 'KeyV'], behind: ['Look behind', 'KeyC'], lights: ['Headlights', 'KeyL'], horn: ['Horn', 'KeyH'], shiftUp: ['Shift up', 'KeyE'], shiftDown: ['Shift down', 'KeyQ'], gearbox: ['Automatic / manual gearbox', 'KeyG'], reset: ['Reload / flip car upright', 'KeyR'], garage: ['Garage', 'KeyB'], bag: ['Inventory', 'KeyI'], next: ['Next slot', 'KeyZ'], drop: ['Drop what you hold', 'KeyJ'], dev: ['Dev menu', 'Backquote'],
  panel: ['Hallucination editor', 'Tab'], sober: ['Normal vision on / off', 'KeyN'], random: ['Randomize effects', 'KeyX'], presetNext: ['Next preset', 'Period'], presetPrev: ['Previous preset', 'Comma'], doseUp: ['Stronger', 'BracketRight'], doseDown: ['Weaker', 'BracketLeft'], quick: ['Quick effect bar', 'KeyT'], hud: ['Hide interface', 'KeyU'], music: ['Play / pause music', 'KeyM'],
};
export const settingsDefaults = () => ({ v: 1, gfx: { preset: 'high', ...GFX.high, bloomAmt: 1, saturation: 1, contrast: 1, warmth: 0 }, vsync: true, fpsCap: 0, showFps: false, fullscreen: true, fov: 72, sens: 1, invertY: false, bob: true, calm: true, manual: false, units: 'mph', binds: Object.fromEntries(Object.entries(BINDS).map(([k, v]) => [k, v[1]])), audio: audioDefaults(), sandbox: { fight: 0.1, crash: crashDefaults(), subs: subDefaults() }, quick: ['breathe', 'melt', 'fractal', 'kaleido', 'outline', 'trails', 'huecycle', 'fold'], seenNotice: false });
// Fills gaps and drops values of the wrong type, so an old or damaged settings file never breaks the game.
export function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return base;
  for (const k of Object.keys(base)) { const a = base[k], b = over[k]; if (b === undefined || b === null) continue; if (Array.isArray(a)) { if (Array.isArray(b) && b.length === a.length && b.every((x) => typeof x === typeof a[0])) base[k] = b; } else if (a && typeof a === 'object') merge(a, b); else if (typeof a === typeof b && (typeof a !== 'number' || Number.isFinite(b))) base[k] = b; }
  return base;
}
