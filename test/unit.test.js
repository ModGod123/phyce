import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three'; import { GameAudio, VOICES, bend } from '../src/audio/audio.js';
import { EFFECTS, CATEGORIES, defaults, RANGES } from '../src/trip/effects.js';
import { PALETTES, paletteBytes } from '../src/trip/palettes.js';
import { BUILTIN } from '../src/trip/presets.js';
import { findRoute } from '../src/world/route.js'; import { carHurt } from '../src/play/tumble.js'; import { cleanMods, fitted, kindsFor, modDefaults, modesOf } from '../src/play/mods.js'; import { Sheet, N } from '../src/play/fluid.js';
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
    const t60 = go({ gas: 1 }, 25, () => d.speed > 26.8); assert.ok(t60 > 2 && t60 < 22, `${id} 0-60 in ${t60}`); const z = d.body.translation().z; go({ brake: 1 }, 10, () => d.speed < 0.3); const m = z - d.body.translation().z; assert.ok(m > 18 && m < 80, `${id} stops in ${m} m`); go({ brake: 1 }, 2); assert.ok(d.speed < -2, `${id} reverses`);
    go({ gas: 1, steer: 1 }, 6); const q = d.body.rotation(); assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) > (CARS[id].bike ? 0.6 : 0.8), `${id} rolled over`); d.dispose();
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

test('routes follow real streets from door to door', () => {
  for (const [a, b] of [[{ x: 38, z: -52 }, { x: 300, z: 210 }], [{ x: -600, z: -600 }, { x: 610, z: 590 }], [{ x: 0, z: 0 }, { x: 5, z: 3 }]]) { const r = findRoute(a, b); assert.ok(r && r.pts.length >= 1 && r.pts.every((p) => Number.isFinite(p.x + p.z)), JSON.stringify(r)); assert.ok(r.length >= 0 && r.length < 4 * (Math.abs(a.x - b.x) + Math.abs(a.z - b.z)) + 400, String(r.length)); }
});
test('settings from 1.6 move to the new keys, and hand-picked keys stay', () => {
  const old = loadSettings({ binds: { dev: 'Backquote', panel: 'Tab', music: 'KeyM', jump: 'KeyO' } }).binds; assert.deepEqual([old.dev, old.panel, old.music, old.map, old.jump], ['Tab', 'Backquote', 'KeyP', 'KeyM', 'KeyO']);
  const own = loadSettings({ binds: { dev: 'F2', horn: 'KeyM', music: 'F3' } }).binds; assert.deepEqual([own.dev, own.horn, own.map], ['F2', 'KeyM', '']); const now = loadSettings({ v: 2, binds: { dev: 'Backquote', panel: 'Tab' } }).binds; assert.deepEqual([now.dev, now.panel], ['Backquote', 'Tab'], 'a later choice is kept');
});
test('faster and heavier cars hurt more, and a nudge does not', () => { assert.equal(carHurt(2), 0); assert.ok(carHurt(7) < 25 && carHurt(14) < 100 && carHurt(26) > 100); assert.ok(carHurt(14, 9000) > carHurt(14)); });
test('gun parts are checked and change the gun', () => { assert.deepEqual(cleanMods({ pistol: { optic: 'nuke', side: 'light' }, bat: { optic: 'holo' }, smg: 'x' }), { pistol: { ...modDefaults(), side: 'light' } }); const a = fitted('smg', null), b = fitted('smg', { ...modDefaults(), under: 'grip', muzzle: 'brake', mag: 'long' }); assert.ok(b.kick[0] < a.kick[0] && b.mag > a.mag); assert.notEqual(a.kick, b.kick); });
test('blood runs down a wall, pools on a floor, and is never made from nothing', () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), sum = (s) => s.h.reduce((a, b) => a + b, 0), low = (s) => { let m = 0, w = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { m += s.h[j * N + i] * j; w += s.h[j * N + i]; } return m / w; };
  const wall = new Sheet().open(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0), V(0, 1, 0), 1), floor = new Sheet().open(V(0, 0, 0), V(0, 1, 0), V(1, 0, 0), V(0, 0, 1), 0); for (const s of [wall, floor]) { s.pour(s.o, 60, 0.06); const v = sum(s), y = low(s), n = s.h.filter((h) => h > 0.02).length; for (let i = 0; i < 300; i++) s.step(1 / 30); assert.ok(sum(s) <= v * 1.35 && sum(s) > v * 0.6, `${v} ${sum(s)}`); assert.ok(s.h.every((h) => Number.isFinite(h) && h >= 0)); if (s === wall) assert.ok(low(s) < y - 1, 'ran down'); else { assert.ok(Math.abs(low(s) - y) < 1); assert.ok(s.h.filter((h) => h > 0.02).length > n, 'spread'); } }
});
test('the bike turns without spinning, straightens up, and wheelies on request', async () => {
  const p = await createPhysics([], []), d = new Drive(p.R, p.world, 'bike', { x: 0, y: 0.05, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }), go = (o, s) => { for (let t = 0; t < s; t += STEP) { d.step(STEP, { steer: 0, gas: 0, brake: 0, hand: 0, ...o }); p.world.step(); } }, at = () => { const q = d.body.rotation(), v = d.body.linvel(), fx = -2 * (q.x * q.z + q.w * q.y), fz = 2 * (q.x * q.x + q.y * q.y) - 1; return { up: 1 - 2 * (q.x * q.x + q.z * q.z), nose: -2 * (q.y * q.z - q.w * q.x), slide: Math.abs(Math.atan2(fx * v.z - fz * v.x, fx * v.x + fz * v.z)), spin: Math.abs(d.body.angvel().y) }; };
  go({}, 1); for (const v of [5, 10, 18, 30]) { for (let i = 0; i < 600 && d.speed < v; i++) go({ gas: 1 }, STEP); go({ gas: 0.4, steer: 1 }, 1.5); assert.ok(at().slide < 0.25 && at().spin > 0.1, `${v} m/s: ${JSON.stringify(at())}`); go({ gas: 0.4 }, 1); assert.ok(at().spin < 0.05 && at().up > 0.98, `${v} m/s, let go: ${JSON.stringify(at())}`); }
  go({ brake: 1 }, 1.5); assert.ok(Math.abs(at().nose) < 0.12, 'a dive, no more'); for (let i = 0; i < 600 && d.speed < 15; i++) go({ gas: 1 }, STEP); go({ brake: 1, slow: 1 }, 0.7); assert.ok(at().nose < -0.2 && at().nose > -0.7, 'back wheel up: ' + at().nose); go({ gas: 0.4 }, 1); assert.ok(Math.abs(at().nose) < 0.08 && at().up > 0.98, JSON.stringify(at())); go({ gas: 1, slow: 1 }, 2.5); assert.ok(at().nose > 0.4 && at().nose < 0.85, 'front wheel up: ' + at().nose); go({ gas: 0.5 }, 1.5); assert.ok(Math.abs(at().nose) < 0.05, 'and down again');
});
test('every scope can be seen through', async () => {
  const { gunParts, attachment } = await import('../src/play/gunmesh.js'), { ITEMS } = await import('../src/play/items.js'), side = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const clear = (geos, y, name) => { for (const [x, dy] of [[0.004, 0.005], [-0.004, 0.005], [0.006, -0.002], [-0.006, -0.002]]) { const ray = new THREE.Raycaster(new THREE.Vector3(x, y + dy, 0.5), new THREE.Vector3(0, 0, -1), 0, 1.2); for (const g of geos) assert.equal(ray.intersectObject(new THREE.Mesh(g, side)).length, 0, `${name} blocks the view`); } };
  for (const id of ['crossbow', 'railgun', 'bullpup', 'rifle', 'launcher']) { const p = gunParts(id); clear([(p.body.geo || p.body)], ITEMS[id].sight[1], id); }
  clear([attachment('holo')], 0.0275, 'holo'); clear([attachment('x3')], 0.03, 'x3'); clear([attachment('box')], 0.0204, 'closed red dot');
});
test('a switch makes the pistol fully automatic, and only the pistol takes its parts', () => {
  const all = { ...modDefaults(), optic: 'box', muzzle: 'comp', side: 'lamp', mag: 'drum', trigger: 'gold', auto: 'switch' }, a = fitted('pistol', null), b = fitted('pistol', all);
  assert.deepEqual(cleanMods({ pistol: all, smg: { mag: 'drum', auto: 'switch' } }), { pistol: all }); assert.ok(!modesOf('pistol', modDefaults()) && modesOf('pistol', all)[0] === 'auto'); assert.ok(!a.auto && b.auto && b.rpm > 2 * a.rpm && b.mag === 50 && b.kick[0] < a.kick[0]); assert.ok(!kindsFor('smg', 'mag').some(([k]) => k === 'drum'));
});
test('no car has broken surfaces: a missing normal shows as white glare', async () => {
  const { carGeometry } = await import('../src/play/carmesh.js'); for (const id in CARS) for (const [k, g] of Object.entries(carGeometry(CARS[id], 0))) for (const a of ['position', 'normal']) assert.ok(!g?.attributes || g.attributes[a].array.every(Number.isFinite), `${id} ${k} ${a}`);
});
test('every part of both stories starts with a real chapter, in order', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/ui/tale.js', import.meta.url), 'utf8'), PARTS = new Function('return ' + /export const PARTS = (.*);/.exec(src)[1])(), { CHAPTERS } = await import('../src/story/chapters.js'), { ACTS } = await import('../src/deal/acts.js');
  for (const [k, book] of [['story', CHAPTERS], ['dealer', ACTS]]) { const at = PARTS[k].map(([, t]) => book.findIndex((c) => c.title === t)); assert.equal(at[0], 0); assert.ok(at.every((v, i) => !i || v > at[i - 1]), `${k}: ${at}`); }
});

test('the loudest mix never passes what a sound card can play', () => { let last = -1; for (let x = -40; x <= 40; x += 0.01) { const y = bend(x); assert.ok(Math.abs(y) <= 0.951 && y >= last - 1e-9); last = y; } assert.equal(bend(0.4), 0.4); });
test('the bunny-hop hack builds speed up to its limit, and lets go of it when jump is released', async () => {
  const p = await createPhysics([], []), w = new Walker(p, 0, 0, 0), go = (n, up) => { let air = 0; for (let i = 0; i < n; i++) { w.step(STEP, { x: 0, y: 1, sprint: true, up, jump: false }, 0); p.world.step(); air += !w.grounded; } return air / n; }; go(60, false); const run = -w.vel.z; go(300, true); assert.ok(-w.vel.z < run + 0.1, 'holding jump does nothing without the hack');
  w.hop = 14; const air = go(900, true); assert.ok(air > 0.8 && Math.abs(-w.vel.z - 14) < 0.2, `${air} ${w.vel.z}`); go(120, false); assert.ok(-w.vel.z < run + 0.3, String(w.vel.z));
});

test('a big fight never plays more short sounds than the audio thread can keep up with', () => {
  const a = new GameAudio(), cut = [], add = (vol) => { if (!a.room(vol)) return false; a.live.push({ vol, len: 1, t: a.c.currentTime, g: { gain: { cancelAndHoldAtTime() {}, setTargetAtTime() {} } }, src: { stop: () => cut.push(vol) } }); return true; }; a.c = { currentTime: 0 };
  for (let i = 0; i < VOICES; i++) assert.ok(add(i ? 1 : 0.5)); assert.equal(add(0.1), false, 'a quiet one waits'); assert.ok(add(2)); assert.deepEqual(cut, [0.5], 'the faintest makes way'); for (let i = 0; i < 500; i++) add(1.5); assert.equal(a.live.length, VOICES); a.c.currentTime = 2; assert.ok(add(0.01)); assert.equal(a.live.length, 1, 'finished ones are forgotten');
});

test('every part fits its gun: finite numbers, and saves keep it', async () => {
  const { PARTS, FITS } = await import('../src/play/mods.js');
  for (const id in FITS) { let n = 0; for (const slot of FITS[id]) for (const [kind] of kindsFor(id, slot)) { const m = { ...modDefaults(), [slot]: kind }; n++; for (const [k, x] of Object.entries(fitted(id, m))) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${id} ${slot} ${kind} ${k}`); if (kind !== 'none') assert.equal(cleanMods({ [id]: m })[id][slot], kind); } assert.ok(n > 12, id); }
  assert.ok(PARTS.finish && PARTS.charm);
});

test('close-up vehicle and wheel models have no broken points, and stay the size of the ordinary ones', async () => {
  const { carGeometry, wheelGeometry } = await import('../src/play/carmesh.js'), { CARS } = await import('../src/play/carspecs.js'), ok = (g) => { for (const n of ['position', 'normal']) for (const x of g.attributes[n].array) if (!Number.isFinite(x)) return false; return true; };
  for (const id of ['sedan', 'hyper', 'fire', 'pickup', 'chopper', 'bike']) { const f = carGeometry(CARS[id], -1), h = carGeometry(CARS[id], 0); assert.ok(ok(f.body) && ok(f.glass), id); f.body.computeBoundingBox(); h.body.computeBoundingBox(); for (const k of ['min', 'max']) assert.ok(f.body.boundingBox[k].distanceTo(h.body.boundingBox[k]) < 0.05, `${id} ${k} ${f.body.boundingBox[k].toArray()} ${h.body.boundingBox[k].toArray()}`); assert.ok(f.body.attributes.position.count > h.body.attributes.position.count * 1.5); }
  for (let k = 0; k < 7; k++) assert.ok(ok(wheelGeometry(k, -1)));
});
