import test from 'node:test'; import assert from 'node:assert/strict';
import { EFFECTS, CATEGORIES, defaults, RANGES } from '../src/trip/effects.js';
import { PALETTES, paletteBytes } from '../src/trip/palettes.js';
import { BUILTIN } from '../src/trip/presets.js';
import { cleanEffects, TripEngine } from '../src/trip/engine.js';
import { U } from '../src/core/materials.js';
import { settingsDefaults, merge } from '../src/core/settings.js';
import { signal, CYCLE, hasRoad } from '../src/world/city.js';
import { CARS } from '../src/play/carspecs.js';
import { createPhysics, STEP, Walker, Drive } from '../src/play/physics.js';

test('effect registry is complete and consistent', () => {
  assert.equal(new Set(EFFECTS.map((e) => e.id)).size, EFFECTS.length); const cats = new Set(CATEGORIES.map((c) => c.id));
  for (const e of EFFECTS) { assert.ok(cats.has(e.cat), e.id); assert.ok(e.note && e.name, e.id); assert.ok(e.stage === 'engine' || e.glsl.trim(), e.id); }
  assert.equal(paletteBytes().length, 256 * PALETTES.length * 4);
});
test('all seven presets load, and only Custom starts empty', () => { assert.equal(BUILTIN.length, 7); for (const p of BUILTIN) { const n = Object.values(p.effects).filter((e) => e.on).length; p.id === 'custom' ? assert.equal(n, 0) : assert.ok(n >= 8, p.id); assert.deepEqual(cleanEffects(p.effects), p.effects); } });
test('damaged profiles are repaired, not trusted', () => {
  const c = cleanEffects({ melt: { on: 1, intensity: 99, speed: NaN, palette: 'nope', colorA: 'url(x)', blend: 2.4, seed: -5 }, ghost: null, hacker: { on: true } });
  assert.equal(c.melt.on, true); assert.equal(c.melt.intensity, RANGES.intensity[1]); assert.equal(c.melt.speed, defaults('melt').speed); assert.equal(c.melt.palette, 'spectrum'); assert.equal(c.melt.colorA, defaults('melt').colorA); assert.equal(c.melt.blend, 2); assert.equal(c.melt.seed, 0); assert.ok(!('hacker' in c)); assert.equal(cleanEffects(null).melt.on, false);
});
test('settings merge keeps good values and drops wrong types', () => { const s = merge(settingsDefaults(), { fov: 90, sens: 'fast', gfx: { ao: false, scale: null }, quick: [1, 2], extra: 1 }); assert.equal(s.fov, 90); assert.equal(s.sens, 1); assert.equal(s.gfx.ao, false); assert.equal(s.gfx.scale, 1); assert.equal(s.quick.length, 8); assert.ok(!('extra' in s)); });
test('trip engine eases in, returns to normal vision, and survives a round trip', () => {
  const t = new TripEngine(U); t.loadPreset(BUILTIN[1]); for (let i = 0; i < 300; i++) t.update(1 / 30); assert.ok(t.level > 0.5); assert.equal(U.uWarpOn.value, 1); const saved = JSON.parse(JSON.stringify(t.serialize()));
  t.normalVision(); for (let i = 0; i < 300; i++) t.update(1 / 30); assert.equal(t.level, 0); assert.equal(U.uWarpOn.value, 0); t.restore(saved); assert.equal(t.presetId, 'lsd'); assert.equal(t.sober, false); assert.deepEqual(t.effects, saved.effects);
  for (let k = 0; k < 40; k++) { t.randomize(); assert.deepEqual(cleanEffects(t.effects), t.effects, 'random mixes stay inside every slider range'); }
});
test('traffic lights never show green both ways', () => { for (let t = 0; t < CYCLE; t += 0.05) assert.ok(!(signal('x', t) < 2 && signal('z', t) < 2), `t=${t}`); assert.equal(hasRoad('x', 50, -50), false); assert.equal(hasRoad('z', 50, -50), true); });
test('every car settles, accelerates, brakes and stays upright', async () => {
  const p = await createPhysics([], []);
  for (const id of Object.keys(CARS)) {
    const d = new Drive(p.R, p.world, id, { x: 0, y: 0.05, z: 400 }, { x: 0, y: 0, z: 0, w: 1 }), go = (o, s, until) => { let t = 0; for (; t < s && !until?.(); t += STEP) { d.step(STEP, { steer: 0, gas: 0, brake: 0, hand: 0, ...o }); p.world.step(); } return t; }; go({}, 1.5); const y = d.body.translation().y; assert.ok(Math.abs(y) < 0.12, `${id} rests at ${y}`);
    const t60 = go({ gas: 1 }, 25, () => d.speed > 26.8); assert.ok(t60 > 3 && t60 < 16, `${id} 0-60 in ${t60}`); const z = d.body.translation().z; go({ brake: 1 }, 10, () => d.speed < 0.3); const m = z - d.body.translation().z; assert.ok(m > 20 && m < 70, `${id} stops in ${m} m`); go({ brake: 1 }, 2); assert.ok(d.speed < -2, `${id} reverses`);
    go({ gas: 1, steer: 1 }, 6); const q = d.body.rotation(); assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) > 0.8, `${id} rolled over`); d.dispose();
  }
});
test('walking climbs kerbs and stairs, and stops at walls', async () => {
  const stairs = Array.from({ length: 10 }, (_, k) => ({ x: 3 + k * 0.42, y: 0, z: 0, w: 0.44, h: 0.25 * (k + 1), d: 3 })), p = await createPhysics([...stairs, { x: -4, y: 0, z: 0, w: 0.5, h: 3, d: 6 }], []), w = new Walker(p, 0, 0.05, 0), go = (yaw, s) => { for (let t = 0; t < s; t += STEP) { w.step(STEP, { x: 0, y: 1 }, yaw); p.world.step(); } };
  go(-Math.PI / 2, 2.4); assert.ok(w.pos.y > 1.8, `climbed to ${w.pos.y}`); w.teleport(0, 0.05, 0); go(Math.PI / 2, 3); assert.ok(w.pos.x > -3.75 && w.pos.x < -3, `stopped at ${w.pos.x}`);
});

import { loadSettings, GFX } from '../src/core/settings.js';
import { STEPS, CRIMES, starsFor } from '../src/play/police.js';
test('old saves and odd values still give complete graphics settings', () => { const old = loadSettings({ gfx: { preset: 'high', shader: 2, msaa: 4, shadows: 2 }, bob: false }); assert.equal(old.gfx.aa, GFX.high.aa); assert.ok(!('shader' in old.gfx)); const odd = loadSettings({ gfx: { preset: 'nope', aa: 'x', scale: 90, tex: 77, view: -4 } }); assert.deepEqual([odd.gfx.preset, odd.gfx.aa, odd.gfx.scale, odd.gfx.tex, odd.gfx.view], ['custom', 'fxaa', 2, 3, 200]); });
test('every preset sets every graphics option', () => { const keys = Object.keys(GFX.high).sort(); for (const [id, g] of Object.entries(GFX)) assert.deepEqual(Object.keys(g).sort(), keys, id); });
test('stars follow trouble', () => { assert.equal(starsFor(0), 0); assert.equal(starsFor(0.99), 0); STEPS.slice(1).forEach((h, i) => assert.equal(starsFor(h), i + 1)); assert.equal(starsFor(999), 5); for (const [k, [add, min]] of Object.entries(CRIMES)) assert.ok(add > 0 && min >= 1 && min <= 5, k); });
