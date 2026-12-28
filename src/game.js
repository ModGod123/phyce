import * as THREE from 'three';
import { U, carDepth, carMaterial, glassMaterial, looseMaterial, patch } from './core/materials.js';
import { buildTextures } from './core/textures.js';
import { Pipeline } from './core/pipeline.js';
import { store } from './core/store.js';
import { settingsDefaults, merge, GFX } from './core/settings.js';
import { buildCity, KERB, inPark, signal } from './world/city.js';
import { Sky, Particles, envDefaults, WEATHERS, SKIES } from './world/sky.js';
import { People } from './world/people.js';
import { Fleet } from './play/fleet.js';
import { createPhysics, Walker, CarBodies, Drive, STEP } from './play/physics.js';
import { CARS, CAR_IDS } from './play/carspecs.js';
import { steeringGeometry } from './play/carmesh.js';
import { TripEngine, BUILTIN, cleanEffects } from './trip/engine.js';
import { GameAudio } from './audio/audio.js';
import { Sandbox } from './play/sandbox.js';
import { cleanInv, invDefaults } from './play/items.js';

const clamp = THREE.MathUtils.clamp, V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const START = { x: 38, y: KERB, z: -52, yaw: 0.35 };

export class Game {
  constructor(canvas) { this.canvas = canvas; this.keys = new Set(); this.pressed = new Set(); this.mouse = { x: 0, y: 0 }; this.mode = 'loading'; this.view = 'first'; this.carView = 'chase'; this.yaw = START.yaw; this.pitch = 0; this.time = 0; this.acc = 0; this.env = envDefaults(); this.audio = new GameAudio(); this.hooks = {}; this.profiles = []; this.saves = { auto: null, slots: [] }; this.fps = 60; this.frames = []; this.look = { yaw: 0, pitch: 0, idle: 9 }; this.camPos = V(); this.camQ = new THREE.Quaternion(); this.shake = 0; this.dist = 0; }
  emit(n, ...a) { this.hooks[n]?.(...a); }

  async init(progress) {
    this.settings = merge(settingsDefaults(), await store.get('settings')); this.loadProfiles(await store.get('profiles')); const sv = await store.get('saves'); if (sv && typeof sv === 'object') this.saves = { auto: sv.auto || null, slots: Array.isArray(sv.slots) ? sv.slots.filter((x) => x && x.id && x.state) : [] };
    const g = this.settings.gfx, r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false })); r.info.autoReset = false; r.autoClear = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.debug.checkShaderErrors = !!globalThis.PHYCE_DEBUG; r.setPixelRatio(1);
    const wait = async (t, f) => { progress(t, f); await new Promise((ok) => setTimeout(ok, 20)); };
    await wait('Mixing asphalt, brick and glass', 0.08); const tex = buildTextures(r, globalThis.PHYCE_TEX || (g.shader > 0 ? 1024 : 512)); U.uAlb.value = tex.albedo; U.uDet.value = tex.detail;
    await document.fonts?.load('800 64px Archivo').catch(() => {}); await wait('Raising the city', 0.25); this.scene = new THREE.Scene(); this.city = buildCity(); this.scene.add(this.city.group);
    await wait('Pouring the ground', 0.45); this.phys = await createPhysics(this.city.colliders, this.city.ramps); this.walker = new Walker(this.phys, START.x, START.y, START.z);
    await wait('Parking the cars', 0.58); this.fleet = new Fleet({ carMat: carMaterial(), glassMat: glassMaterial(), depth: carDepth() }, this.city.parked, { traffic: 46 }); this.scene.add(this.fleet.group); this.bodies = new CarBodies(this.phys, this.fleet);
    await wait('Waking the neighbours', 0.68); this.people = new People(110); this.scene.add(this.people.group);
    this.sky = new Sky(r, this.scene); this.parts = new Particles(this.scene); this.camera = new THREE.PerspectiveCamera(72, 1, 0.08, 4200); this.camera.rotation.order = 'YXZ'; this.lamp = new THREE.SpotLight('#fff1d6', 0, 75, 0.62, 0.55, 1.4); this.scene.add(this.lamp, this.lamp.target); this.cockpit();
    this.trip = new TripEngine(U); this.trip.calmFlashes = this.settings.calm; this.pipe = new Pipeline(r, this.trip); this.sb = new Sandbox(this); this.fleet.damage = this.sb.damage; this.applyGraphics(); this.resize(); addEventListener('resize', () => this.resize()); this.bindInput();
    await wait('Compiling shaders', 0.8); this.audio.cfg = this.settings.audio; this.attract(); this.update(0.016); r.compile(this.scene, this.camera); this.draw(0.016); await wait('Opening your eyes', 1); this.setMode('menu');
  }
  loadProfiles(p) { this.profiles = Array.isArray(p) ? p.filter((x) => x && typeof x.name === 'string' && x.effects).map((x) => ({ id: String(x.id), name: x.name.slice(0, 40), about: String(x.about || '').slice(0, 120), effects: cleanEffects(x.effects) })) : []; }

  // ── Settings
  saveSettings() { clearTimeout(this._ss); this._ss = setTimeout(() => store.set('settings', this.settings), 250); }
  usePreset(name) { Object.assign(this.settings.gfx, GFX[name], { preset: name }); this.applyGraphics(); this.saveSettings(); }
  applyGraphics() {
    const g = this.settings.gfx, r = this.renderer; g.ultra = g.shader > 2; r.shadowMap.enabled = g.shadows > 0; this.sky.sun.castShadow = g.shadows > 0; this.sky.setShadow([1024, 1024, 2048, 4096][g.shadows], [70, 70, 95, 120][g.shadows]);
    if (this._sh !== (g.shadows > 0)) { this._sh = g.shadows > 0; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } if (this.trip.quality !== g.trip) this.trip.quality = g.trip; this.pipe.configure(g);
  }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.pipe.resize(w, h); }

  // ── Input
  bindInput() {
    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
    addEventListener('keydown', (e) => { if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; } if (typing()) return; if (e.code === 'Escape') { this.emit('escape'); return; } if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && this.playing) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.pressed.add(e.code); if (this.playing) this.command(e.code); } });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); if (this.mode === 'play' && !globalThis.PHYCE_DEBUG) this.emit('escape'); });
    const move = (e, k) => { this.mouse.x += clamp(e.movementX, -300, 300) * k; this.mouse.y += clamp(e.movementY, -300, 300) * k; }; let drag = false;
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === this.canvas) move(e, 1); else if (drag && this.playing) move(e, 1); }); this.btn = { fire: false, aim: false, hit: false }; this.canvas.addEventListener('mousedown', (e) => { document.activeElement?.blur?.(); if (this.mode !== 'play') { drag = true; return; } if (document.pointerLockElement !== this.canvas && !globalThis.PHYCE_DEBUG) { this.lock(); return; } if (e.button === 0) this.btn.fire = this.btn.hit = true; if (e.button === 2) this.btn.aim = true; }); addEventListener('mouseup', (e) => { drag = false; if (e.button === 0) this.btn.fire = false; if (e.button === 2) this.btn.aim = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.mode === 'play' && !this.unlocking) this.emit('escape'); this.unlocking = false; });
    addEventListener('wheel', (e) => { if (this.mode === 'play') this.setDose(this.trip.dose - Math.sign(e.deltaY) * 0.05); }, { passive: true });
  }
  lock() { const p = this.canvas.requestPointerLock?.(); p?.catch?.(() => {}); }
  unlock() { if (document.pointerLockElement) { this.unlocking = true; document.exitPointerLock(); } }
  get playing() { return ['play', 'panel', 'dev', 'bag'].includes(this.mode); }
  held(a) { return this.keys.has(this.settings.binds[a]) || (a === 'forward' && this.keys.has('ArrowUp')) || (a === 'back' && this.keys.has('ArrowDown')) || (a === 'left' && this.keys.has('ArrowLeft')) || (a === 'right' && this.keys.has('ArrowRight')) ? 1 : 0; }
  command(code) {
    const b = this.settings.binds, is = (a) => b[a] === code, T = this.trip;
    if (is('enter')) this.interact(); else if (is('dev')) this.emit('dock', 'dev'); else if (is('bag')) this.emit('dock', 'bag'); else if (is('next')) this.sb.guns.cycle(); else if (is('panel')) this.emit('panel'); else if (is('sober')) T.sober ? T.resume() : T.normalVision(); else if (is('random')) { T.randomize(); this.emit('toast', 'New random mix'); } else if (is('doseUp')) this.setDose(T.dose + 0.1); else if (is('doseDown')) this.setDose(T.dose - 0.1); else if (is('hud')) this.emit('hud'); else if (is('quick')) this.emit('quick'); else if (is('music')) { if (this.audio.list.length) this.audio.toggle(); else this.emit('toast', 'No songs yet. Add some in Audio settings.'); } else if (is('garage')) this.emit('garage');
    if (is('camera')) { if (this.car) this.carView = this.carView === 'chase' ? 'cockpit' : 'chase'; else this.view = this.view === 'first' ? 'third' : 'first'; }
    if (this.car) { const d = this.car.drive; if (is('lights')) { this.car.manualLight = !(this.car.light > 0); } if (is('horn')) this.audio.horn(); if (is('gearbox')) { this.settings.manual = d.manual = !d.manual; if (d.gear < 1) d.gear = 1; this.saveSettings(); this.emit('toast', d.manual ? 'Manual gearbox' : 'Automatic gearbox'); } if (d.manual && is('shiftUp')) d.shift(1); if (d.manual && is('shiftDown')) d.shift(-1); if (is('reset') && (this.sb.guns.def.cls !== 'gun' || !d.onGround)) d.upright(); } if (is('reset')) this.wantReload = true;
    const n = /^Digit([1-8])$/.exec(code); if (n && this.quickKeys) this.quickKeys(n[1] - 1); else if (n && n[1] < 8) { const p = BUILTIN[n[1] - 1]; T.loadPreset(p.id === 'custom' ? this.customPreset() : p); }
  }
  customPreset() { return this.lastCustom || BUILTIN[6]; }
  setDose(v) { this.trip.dose = clamp(Math.round(v * 100) / 100, 0, 1.5); this.trip.changed('dose'); }

  // ── Modes
  setMode(m) { this.mode = m; if (this.btn) this.btn.fire = this.btn.aim = this.btn.hit = false; if (m === 'play') this.lock(); else this.unlock(); this.keys.clear(); this.emit('mode', m); }
  attract() { this.attractT = 0; this.env = { ...envDefaults(), hour: 18.05, flow: false, clouds: 0.5 }; }
  newGame() { this.leaveCar(true); this.trip.effects = cleanEffects({}); this.trip.presetId = 'custom'; this.trip.presetName = 'Clear sight'; this.trip.edited = false; this.trip.dose = 1; this.trip.sober = true; for (const l of Object.values(this.trip.live)) l.i = 0; this.trip.changed('preset'); this.env = envDefaults(); this.walker.teleport(START.x, START.y, START.z); this.yaw = START.yaw; this.pitch = 0; this.view = 'first'; this.lastCustom = null; this.sb.guns.inv = invDefaults(); this.sb.body.clear(); this.sb.hp = 100; this.started = true; this.setMode('play'); }
  snapshot(name) {
    const c = this.car, w = this.walker.pos, small = document.createElement('canvas'); small.width = 320; small.height = 180; try { this.draw(0.016); small.getContext('2d').drawImage(this.canvas, 0, 0, 320, 180); } catch (e) { console.warn('No thumbnail', e); }
    return { id: crypto.randomUUID(), name, date: Date.now(), thumb: small.toDataURL('image/jpeg', 0.72), where: this.placeName(), state: { v: 1, pos: [w.x, w.y, w.z], yaw: this.yaw, pitch: this.pitch, view: this.view, carView: this.carView, env: { ...this.env }, trip: this.trip.serialize(), inv: structuredClone(this.sb.guns.inv), car: c ? { type: c.type, tint: '#' + c.tint.getHexString(), pos: c.pos.toArray(), yaw: Math.atan2(-c.fwd.x, -c.fwd.z) } : null } };
  }
  placeName() { const p = this.focus; if (inPark(p.x, p.z)) return 'Central park'; const d = Math.hypot(p.x / 100, p.z / 100 - 0.5); const side = Math.abs(p.x) > Math.abs(p.z) ? (p.x > 0 ? 'East' : 'West') : p.z > 0 ? 'South' : 'North'; return d < 2.2 ? 'Downtown' : p.x < -250 && p.z > 50 ? 'The yards' : d < 3.6 ? `${side} midtown` : `${side} rows`; }
  async writeSaves() { return store.set('saves', this.saves); }
  async autosave() { if (!this.started) return; this.saves.auto = this.snapshot('Autosave'); return this.writeSaves(); }
  async saveSlot(name) { this.saves.slots.unshift(this.snapshot(name)); this.saves.slots.length = Math.min(this.saves.slots.length, 24); return this.writeSaves(); }
  async deleteSlot(id) { this.saves.slots = this.saves.slots.filter((s) => s.id !== id); return this.writeSaves(); }
  load(save) {
    const s = save?.state; if (!s || !Array.isArray(s.pos) || !s.pos.every(Number.isFinite)) { this.emit('toast', 'That save is damaged and can’t be loaded.'); return false; }
    this.leaveCar(true); this.env = merge(envDefaults(), s.env); if (!SKIES[this.env.sky]) this.env.sky = 'natural'; this.sky.first = undefined; this.sky.cur = {}; this.walker.teleport(clamp(s.pos[0], -465, 465), Math.max(0, s.pos[1]) + 0.05, clamp(s.pos[2], -465, 465)); this.yaw = +s.yaw || 0; this.pitch = clamp(+s.pitch || 0, -1.4, 1.4); this.view = s.view === 'third' ? 'third' : 'first'; this.carView = s.carView === 'cockpit' ? 'cockpit' : 'chase'; this.trip.restore(s.trip); this.sb.guns.inv = cleanInv(s.inv); this.sb.body.clear(); this.sb.hp = 100;
    if (s.car && CARS[s.car.type] && s.car.pos?.every(Number.isFinite)) { const c = this.fleet.add(s.car.type, ...s.car.pos, +s.car.yaw || 0, 'parked'); if (/^#[0-9a-f]{6}$/i.test(s.car.tint)) c.tint.set(s.car.tint); c.pos.y += 0.1; this.clearSpot(c); this.enterCar(c, true); }
    this.started = true; this.setMode('play'); return true;
  }
  saveProfile(name, over = null) { const p = over || { id: crypto.randomUUID(), about: '' }; p.name = name.trim().slice(0, 40) || 'Untitled'; p.effects = structuredClone(this.trip.effects); if (!over) this.profiles.unshift(p); this.trip.presetId = p.id; this.trip.presetName = p.name; this.trip.edited = false; this.trip.changed('saved'); return store.set('profiles', this.profiles); }
  duplicateProfile(p) { const c = { id: crypto.randomUUID(), name: (p.name + ' copy').slice(0, 40), about: p.about || '', effects: structuredClone(p.effects) }; this.profiles.unshift(c); store.set('profiles', this.profiles); return c; }
  deleteProfile(id) { this.profiles = this.profiles.filter((p) => p.id !== id); return store.set('profiles', this.profiles); }
  renameProfile(p, name) { p.name = name.trim().slice(0, 40) || p.name; if (this.trip.presetId === p.id) this.trip.presetName = p.name; this.trip.changed('saved'); return store.set('profiles', this.profiles); }

  // ── Cars
  get car() { return this._car || null; }
  get focus() { return this.car ? this.car.pos : this.walker.pos; }
  clearSpot(c) { for (const o of [...this.fleet.cars]) if (o !== c && o.pos.distanceTo(c.pos) < 5.4) { this.bodies.drop(o); if (o.mode === 'traffic') this.fleet.spawnTraffic(o, c.pos); else this.fleet.remove(o); } }
  prompt() {
    if (this.car) return null; const p = this.walker.pos; for (const i of this.city.interact) if (Math.hypot(p.x - i.x, p.z - i.z) < i.r && Math.abs(p.y - i.y) < 2) return { text: i.label, go: () => this.fade(() => { this.phys.stream(i.to[0], i.to[2]); this.walker.teleport(...i.to); }) };
    const c = this.fleet.nearest(p, 3.4, (o) => !o.dmg?.dead && (o.mode !== 'traffic' || o.speed < 1.5)); return c ? { text: `Drive the ${c.spec.name}`, go: () => this.enterCar(c) } : null;
  }
  interact() { if (this.car) this.leaveCar(); else this.prompt()?.go(); }
  fade(fn) { this.emit('fade', fn); }
  enterCar(c, quiet) {
    this.bodies.drop(c); c.mode = 'driven'; const d = (c.drive = new Drive(this.phys.R, this.phys.world, c.type, { x: c.pos.x, y: c.pos.y + 0.03, z: c.pos.z }, c.quat, this.sb.soft)); if (c.dmg) d.wheels.forEach((w, i) => { w.gone = !!c.dmg.gone[i]; w.flat = !!c.dmg.flat[i]; }); d.manual = this.settings.manual; if (c.speed > 0.5) d.body.setLinvel({ x: -Math.sin(c.yaw) * c.speed, y: 0, z: -Math.cos(c.yaw) * c.speed }, true); c.fwd = V().set(0, 0, -1).applyQuaternion(c.quat); c.from = { p: c.pos.clone(), q: c.quat.clone() }; c.to = { p: c.pos.clone(), q: c.quat.clone() }; c.manualLight = undefined;
    this._car = c; this.walker.enable(false); this.look = { yaw: 0, pitch: 0, idle: 9 }; this.chase = null; this.seat(c); this.sb.apply(); if (!quiet) this.audio.door(); this.emit('car', c);
  }
  leaveCar(force) {
    const c = this.car; if (!c) return; if (!force && Math.abs(c.drive.speed) > 9) { this.emit('toast', 'Slow down to get out'); return; }
    const side = V(), w = c.spec.W / 2 + 0.55; let spot = null; for (const [sx, sz] of [[-1, 0], [1, 0], [-1, 1.4], [1, 1.4], [0, 2]]) { side.set(sx * w, 0, sz === 2 ? c.spec.L / 2 + 0.6 : sz).applyQuaternion(c.quat).add(c.pos); const y = Math.max(0, c.pos.y) + 1.05, hit = this.phys.world.intersectionWithShape({ x: side.x, y: y + 0.12, z: side.z }, { x: 0, y: 0, z: 0, w: 1 }, new this.phys.R.Capsule(0.55, 0.28), undefined, undefined, undefined, c.drive.body); if (!hit) { spot = side.clone(); break; } } if (!spot) { if (!force) { this.emit('toast', 'No room to open a door here'); return; } spot = c.pos.clone().add(new THREE.Vector3(0, c.spec.H, 0)); }
    c.drive.dispose(); c.drive = null; c.mode = 'parked'; c.speed = 0; c.brake = c.rev = c.light = 0; c.wy = null; c.steer = 0; c.yaw = Math.atan2(-c.fwd.x, -c.fwd.z); this._car = null; this.walker.teleport(spot.x, Math.max(0, c.pos.y) + 0.12, spot.z); this.walker.enable(true); this.yaw = c.yaw + this.look.yaw; this.pitch = 0; if (!force) this.audio.door(); this.emit('car', null);
  }
  spawnCar(type, tint) { // garage: puts a car on the nearest street and seats the player in it
    this.leaveCar(true); const p = this.walker.pos, rx = 50 + 100 * Math.round((p.x - 50) / 100), rz = 50 + 100 * Math.round((p.z - 50) / 100), alongZ = Math.abs(rx - p.x) < Math.abs(rz - p.z), c = this.fleet.add(type, 0, 0, 0, 0, 'parked'); let x, z, ry; if (alongZ) { x = clamp(rx, -450, 450) + 5.2; z = p.z; const m = z - (100 * Math.round((z - 50) / 100) + 50); if (Math.abs(m) < 18) z += (m < 0 ? -1 : 1) * (18 - Math.abs(m)); ry = 0; } else { z = clamp(rz, -450, 450) - 5.2; x = p.x; const m = x - (100 * Math.round((x - 50) / 100) + 50); if (Math.abs(m) < 18) x += (m < 0 ? -1 : 1) * (18 - Math.abs(m)); ry = Math.PI / 2; if (inPark(x, z, 3)) { x = -44.8; z = p.z; ry = 0; } }
    c.pos.set(x, 0.05, z); c.quat.setFromAxisAngle(UP, ry); c.yaw = ry; if (tint) c.tint.set(tint); this.clearSpot(c); this.enterCar(c);
  }
  cockpit() {
    const cv = (this.gauge = document.createElement('canvas')); cv.width = 512; cv.height = 192; this.gTex = new THREE.CanvasTexture(cv); this.gTex.colorSpace = THREE.SRGBColorSpace; this.cab = new THREE.Group(); const m = patch(new THREE.MeshBasicMaterial({ map: this.gTex }), { lit: false, key: 'gauge' }); this.dial = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), m); this.wheelM = new THREE.Mesh(steeringGeometry(), looseMaterial()); this.wheelM.receiveShadow = true; this.cab.add(this.dial, this.wheelM); this.dial.frustumCulled = this.wheelM.frustumCulled = false; this.cab.visible = false; this.scene.add(this.cab);
  }
  seat(c) { const s = c.spec, z = s.ws + 0.66; this.dial.position.set(-0.37, s.belt - 0.035, z - 0.01); this.dial.rotation.x = -0.35; this.wheelM.position.set(-0.37, s.belt - 0.1, z + 0.15); this.eye = V().set(-0.37, Math.min(s.H - 0.17, s.belt + 0.32), s.ws + 1.12); }
  drawGauge(d) {
    const x = this.gauge.getContext('2d'), mph = this.settings.units === 'mph', v = Math.abs(d.speed) * (mph ? 2.237 : 3.6), dial = (cx, r, val, max, n, lab, red) => { x.lineWidth = 3; for (let k = 0; k <= n; k++) { const a = 2.4 + (k / n) * 4.6; x.strokeStyle = red && k / n > red ? '#ff4a3a' : '#e9ede8'; x.beginPath(); x.moveTo(cx + Math.cos(a) * r, 98 + Math.sin(a) * r); x.lineTo(cx + Math.cos(a) * (r - (k % 2 ? 6 : 12)), 98 + Math.sin(a) * (r - (k % 2 ? 6 : 12))); x.stroke(); } const a = 2.4 + clamp(val / max, 0, 1) * 4.6; x.strokeStyle = '#ff5a3a'; x.lineWidth = 5; x.beginPath(); x.moveTo(cx, 98); x.lineTo(cx + Math.cos(a) * (r - 14), 98 + Math.sin(a) * (r - 14)); x.stroke(); x.fillStyle = '#e9ede8'; x.font = '600 17px Archivo, sans-serif'; x.textAlign = 'center'; x.fillText(lab, cx, 152); };
    x.fillStyle = '#0a0c0d'; x.fillRect(0, 0, 512, 192); dial(110, 82, d.rpm, d.spec.redline * 1.1, 14, 'rpm', 0.88); dial(402, 82, v, mph ? 160 : 260, 16, mph ? 'mph' : 'km/h'); x.font = '800 64px Archivo, sans-serif'; x.fillText(d.gear < 0 ? 'R' : d.gear === 0 ? 'N' : d.gear, 256, 116); x.font = '600 20px Archivo, sans-serif'; x.fillText(d.manual ? 'manual' : 'auto', 256, 150); this.gTex.needsUpdate = true;
  }

  // ── Frame
  loop = (now) => { if (this.halt) return; requestAnimationFrame(this.loop); const cap = this.settings.fpsCap; if (this.last === undefined) this.last = now; const el = now - this.last; if (cap && el < 1000 / cap - 0.7) return; this.last = cap ? now - (el % (1000 / cap)) * 0.0 : now; const dt = Math.min(el / 1000, 0.1); this.frames.push(el); if (this.frames.length > 120) this.frames.shift(); this.fps += (1000 / Math.max(1, el) - this.fps) * 0.06; try { this.update(dt); const t = performance.now(); this.draw(dt); this.cpu = (this.cpu || 0) * 0.9 + (performance.now() - t) * 0.1; } catch (e) { console.error(e); this.halt = true; this.emit('crash', e); } };
  run() { this.last = undefined; requestAnimationFrame(this.loop); }

  update(dt) {
    const S = this.settings, T = this.trip, D = this.sb.dev, feel = this.sb.body.feel, paused = this.mode === 'pause', menu = this.mode === 'menu' || this.mode === 'loading'; T.musicLevel = this.audio.level; T.update(paused ? 0 : dt); if (paused) dt = 0; else if (!menu) dt = Math.min(dt * D.time, 0.1); this.time += dt;
    const slow = Math.max(0.2, 1 - 0.72 * Math.min(1, T.value('slowmo')) - (feel.slow || 0)), wdt = dt * slow; U.uTime.value += wdt; if (this.env.flow && !menu) this.env.hour = (this.env.hour + (wdt * 24) / (this.env.dayLength * 60)) % 24; if (this.env.flow && !menu && this.env.auto) this.autoWeather(wdt);
    const zs = 1 / this.sb.guns.zoom, mx = this.mouse.x * 0.0021 * S.sens * zs, my = this.mouse.y * 0.0021 * S.sens * zs * (S.invertY ? -1 : 1); this.mouse.x = this.mouse.y = 0; const live = this.playing;
    if (live) { if (this.car) { this.look.yaw -= mx; this.look.pitch = clamp(this.look.pitch - my, -0.7, 0.75); this.look.idle = Math.abs(mx) + Math.abs(my) > 1e-4 ? 0 : this.look.idle + dt; if (this.look.idle > 1.6 && Math.abs(this.car.drive.speed) > 3) { const k = Math.exp(-dt * 2.4); this.look.yaw = Math.atan2(Math.sin(this.look.yaw), Math.cos(this.look.yaw)) * k; this.look.pitch *= k; } } else { this.yaw -= mx; this.pitch = clamp(this.pitch - my, -1.5, 1.5); } }
    const inp = live ? { x: this.held('right') - this.held('left'), y: this.held('forward') - this.held('back'), sprint: this.held('sprint'), slow: this.held('slow'), jump: this.pressed.has(S.binds.jump), up: this.held('jump'), steer: this.held('right') - this.held('left'), gas: this.held('forward'), brake: this.held('back'), hand: this.held('jump') } : { x: 0, y: 0, steer: 0, gas: 0, brake: this.car ? 0.4 : 0, hand: 0 }; if (this.auto) Object.assign(inp, this.auto); this.pressed.clear(); const act = { live: this.mode === 'play', fire: this.btn.fire, fireHit: this.btn.hit, aim: this.btn.aim, reload: this.wantReload }; this.btn.hit = this.wantReload = false;
    const f = this.focus, ped = { x: f.x, y: f.y, z: f.z, inCar: !!this.car, player: true }; const hazards = this.car ? [] : [ped]; for (const p of this.people.list) if (Math.abs(((p.pos.x % 100) + 100) % 100 - 50) < 8 || Math.abs(((p.pos.z % 100) + 100) % 100 - 50) < 8) hazards.push(p.pos);
    if (dt > 0) {
      const center = menu ? this.camera.position : f; if (!D.freezeTraffic) this.fleet.updateTraffic(wdt, center, hazards); U.uSignal.value = this.fleet.t; this.people.t = this.fleet.t; this.people.max = Math.round(110 * S.gfx.crowd); this.people.update(wdt, { x: center.x, z: center.z, inCar: !!this.car || menu }, this.fleet.cars.filter((c) => (c.mode !== 'parked') && Math.hypot(c.pos.x - center.x, c.pos.z - center.z) < 200)); if (this.people.hit) { this.audio.hit('vehicles', 130, 0.8, 0.2, 0.9); }
      this.phys.stream(f.x, f.z); const W = this.walker, flying = D.fly && !this.car && !menu; W.mul = D.speed; W.leap = D.jump; W.grav = D.gravity; if (flying !== this.flying) { this.flying = flying; if (!this.car) W.enable(!flying); } const right = flying && V().set(1, 0, 0).applyQuaternion(this.camera.quaternion); this.bodies.update(f); this.acc = Math.min(this.acc + dt, 0.1); const c = this.car;
      while (this.acc >= STEP) { this.acc -= STEP; if (c) { c.from.p.copy(c.to.p); c.from.q.copy(c.to.q); c.drive.wet = U.uWet.value; c.drive.step(STEP, inp); } else if (flying) W.fly(STEP, inp, this.fwd, right); else W.step(STEP, inp, this.yaw); this.sb.step(STEP); inp.jump = false; this.phys.world.step(); if (c) { const t = c.drive.body.translation(), q = c.drive.body.rotation(); c.to.p.set(t.x, t.y, t.z); c.to.q.set(q.x, q.y, q.z, q.w); } }
      const k = this.acc / STEP; if (c) this.carVisuals(c, k, dt); else { const w = this.walker; (this.feet ||= V()).lerpVectors(w.prev, w.pos, k); } this.bodies.sync(c?.drive, dt); if (c && c.to.p.y < -6) { c.drive.body.setTranslation({ x: 45, y: 0.6, z: 0 }, true); c.drive.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    }
    if (menu) this.menuCamera(dt); else this.cameraUpdate(dt); if (!menu && !paused) this.sway(feel); this.playerBody(dt); if (!paused) this.sb.update(dt, act); U.uFocus.value.copy(menu ? this.camera.position : this.car ? this.car.pos : this.feet || f); if (menu) U.uFocus.value.y = 0; U.uSafe.value = this.car ? 4.2 : menu ? 3 : 2.2;
    this.sky.update(dt || 0.0001, this.env, U.uFocus.value); this.lampUpdate(); this.inside = this.sheltered(); this.parts.update(dt * slow, this.camera, this.sky.cur.rain, this.sky, this.inside, this.pipe.H); this.soundUpdate(dt); if (!paused && !menu) { this.tAuto = (this.tAuto || 0) + dt; if (this.tAuto > 90 && this.mode === 'play') { this.tAuto = 0; this.autosave(); } }
  }
  autoWeather(dt) { this.wT = (this.wT ?? 150) - dt; if (this.wT > 0) return; this.wT = 120 + Math.random() * 200; const k = Object.keys(WEATHERS)[Math.floor(Math.random() * 6)]; this.setWeather(k); }
  setWeather(k) { const w = WEATHERS[k]; Object.assign(this.env, { weather: k, clouds: w.clouds, fog: w.fog, rain: w.rain }); this.emit('env'); }
  carVisuals(c, k, dt) {
    const d = c.drive, s = c.spec; c.pos.lerpVectors(c.from.p, c.to.p, k); c.quat.slerpQuaternions(c.from.q, c.to.q, k); c.fwd.set(0, 0, -1).applyQuaternion(c.quat); c.yaw = Math.atan2(-c.fwd.x, -c.fwd.z); c.speed = d.speed; c.steer = d.steer; c.brake = d.brakeOn ? 1 : 0; c.rev = d.gear < 0 ? 1 : 0; c.light = (c.manualLight ?? (U.uNight.value > 0.25 || U.uRain.value > 0.3)) ? 1 : 0; c.wheel = d.wheels.map((w) => w.spin); c.wy = d.wheels.map((w) => clamp(w.y, s.r - 0.14, s.r + 0.2)); this.walker.pos.copy(c.pos); this.walker.prev.copy(c.pos); this.dist += Math.abs(d.speed) * dt;
    for (const w of d.wheels) if (w.slip > 0.35 && w.at && Math.random() < dt * 32) this.parts.puff(w.at.x, w.at.y + 0.15, w.at.z, (Math.random() - 0.5) * 0.8 + c.fwd.x * d.speed * 0.12, 0.6, (Math.random() - 0.5) * 0.8 + c.fwd.z * d.speed * 0.12, 0.42, 0.24 * w.slip * (1 - U.uWet.value * 0.5), 1.5); if (U.uWet.value > 0.3 && Math.abs(d.speed) > 9 && Math.random() < dt * 40) { const w = d.wheels[2 + (Math.random() < 0.5 ? 0 : 1)]; if (w.at) this.parts.puff(w.at.x, 0.3, w.at.z, 0, 0.9, 0, 0.35, 0.13 * U.uWet.value, 0.7); }
    if (d.impact > 2.2 && !(this.crashT > 0)) { this.crashT = 0.35; this.audio.crash(d.impact); this.shake = Math.min(1, d.impact / 12); d.impact = 0; } this.crashT = (this.crashT || 0) - dt; if (this.carView === 'cockpit') { this.gT = (this.gT || 0) - dt; if (this.gT < 0) { this.gT = 0.05; this.drawGauge(d); } }
  }
  // Unsteady on your feet: slow rolling drift, plus the fast eye jitter of a pill.
  sway(f) { if (!(f.sway > 0.01) && !(f.wiggle > 0.05)) return; const t = this.time, s = f.sway * 0.028, w = f.wiggle * (Math.sin(t * 0.9) > 0.55 ? 1 : 0) * 0.0035, C = this.camera; C.rotateZ(s * Math.sin(t * 0.61) + s * 0.5 * Math.sin(t * 1.13)); C.rotateY(s * 0.8 * Math.sin(t * 0.47) + w * Math.sin(t * 47)); C.rotateX(s * 0.6 * Math.sin(t * 0.73)); this.dirOf(C); }
  playerBody(dt) { const p = this.people.player, w = this.walker, on = this.playing || this.mode === 'pause'; p.show = on && !this.car && this.view === 'third'; if (!p.show) return; p.pos.copy(this.feet); p.air += ((w.grounded ? 0 : 1) - p.air) * Math.min(1, dt * 9); const sp = w.speed || 0; if (this.sb.guns.def.cls === 'gun' || this.sb.guns.punchT > 0) p.yaw = this.yaw; else if (sp > 0.3) { const y = Math.atan2(-w.vel.x, -w.vel.z); let d = y - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 11); } p.atk = Math.max(0, p.atk - dt); p.move += (Math.min(1.9, sp / 2.6) - p.move) * Math.min(1, dt * 9); p.phase += sp * dt * (sp > 4 ? 2.6 : 3.6); }
  cameraUpdate(dt) {
    const C = this.camera, S = this.settings, T = this.trip, dp = T.value('depthpulse'), t = T.phase('depthpulse'), pyaw = this._cy ?? 0, ppitch = this._cp ?? 0; let fov = S.fov; const back = this.playing && this.held('behind') ? Math.PI : 0;
    if (this.car) { const c = this.car, sp = Math.abs(c.drive.speed); fov += Math.min(16, sp * 0.3);
      if (this.carView === 'cockpit') { const v = c.drive.body.linvel(), lat = clamp(-(v.x * c.fwd.z - v.z * c.fwd.x) * 0.002, -0.05, 0.05); C.position.copy(this.eye).add(this._e ||= V()).applyQuaternion(c.quat).add(c.pos); C.quaternion.copy(c.quat).multiply(this.camQ.setFromEuler(new THREE.Euler(this.look.pitch - 0.15, clamp(Math.atan2(Math.sin(this.look.yaw), Math.cos(this.look.yaw)), -2.5, 2.5) + back + c.drive.steer * 0.25 + lat, 0, 'YXZ'))); this.camPos.copy(C.position); }
      else { const vel = c.drive.body.linvel(), hv = Math.hypot(vel.x, vel.z), want = hv > 3 && c.drive.speed > 0 ? Math.atan2(-vel.x, -vel.z) : c.yaw, L = 3.6 + c.spec.L * 0.62 + sp * 0.03, H = c.spec.H * 0.62 + 1.15; if (!this.chase) this.chase = { yaw: c.yaw }; let d = want - this.chase.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.chase.yaw += d * (1 - Math.exp(-dt * (2.2 + sp * 0.12))); const y = this.chase.yaw + this.look.yaw + back, pt = clamp(-0.13 + this.look.pitch, -1.2, 0.5), tgt = (this._tg ||= V()).copy(c.pos); tgt.y += H; const dir = (this._d ||= V()).set(Math.sin(y) * Math.cos(pt), -Math.sin(pt), Math.cos(y) * Math.cos(pt)); const D = this.camHit(tgt, dir, L, c.drive.body); C.position.copy(tgt).addScaledVector(dir, D); C.rotation.set(pt, y, 0, 'YXZ'); } this.cab.visible = this.carView === 'cockpit'; if (this.cab.visible) { this.cab.position.copy(c.pos); this.cab.quaternion.copy(c.quat); this.wheelM.rotation.set(-0.35, 0, c.drive.steer * 5.5, 'XYZ'); } }
    else { this.cab.visible = false; const w = this.walker, p = this.feet || w.pos, sp = w.speed || 0; if (sp > 4) fov += 5; this.eyeY = (this.eyeY ?? p.y) + (p.y - (this.eyeY ?? p.y)) * (1 - Math.exp(-dt * 16)); if (Math.abs(this.eyeY - p.y) > 1) this.eyeY = p.y; this.dip = ((this.dip || 0) + (w.landed || 0) * 0.16) * Math.exp(-dt * 9); w.landed = 0; const bob = S.bob && w.grounded ? Math.min(1, sp / 3) : 0, ph = w.stride * 2.5; this.bobK = (this.bobK || 0) + (bob - (this.bobK || 0)) * Math.min(1, dt * 7);
      if (this.view === 'first') { C.position.set(p.x, this.eyeY + 1.68 - this.dip + Math.abs(Math.sin(ph * 0.5 + 0.8)) * 0.045 * this.bobK, p.z); C.position.x += Math.cos(this.yaw) * Math.sin(ph * 0.5) * 0.022 * this.bobK; C.position.z -= Math.sin(this.yaw) * Math.sin(ph * 0.5) * 0.022 * this.bobK; C.rotation.set(this.pitch, this.yaw + back, Math.sin(ph * 0.5) * 0.0035 * this.bobK, 'YXZ'); }
      else { const y = this.yaw + back, tgt = (this._tg ||= V()).set(p.x + Math.cos(y) * 0.42, this.eyeY + 1.62, p.z - Math.sin(y) * 0.42), pt = clamp(this.pitch, -1.35, 0.95), dir = (this._d ||= V()).set(Math.sin(y) * Math.cos(pt), -Math.sin(pt), Math.cos(y) * Math.cos(pt)); C.position.copy(tgt).addScaledVector(dir, this.camHit(tgt, dir, 3.1)); C.rotation.set(pt, y, 0, 'YXZ'); } }
    if (this.shake > 0.01) { C.position.x += (Math.random() - 0.5) * this.shake * 0.22; C.position.y += (Math.random() - 0.5) * this.shake * 0.22; this.shake *= Math.exp(-dt * 7); }
    if (dp > 0.001) { const p = T.effects.depthpulse; fov *= 1 + dp * 0.42 * p.scale * Math.sin(t * 0.7) * (0.8 + 0.2 * Math.sin(t * 2.3 * p.frequency)); } this.fovS = (this.fovS ?? fov) + (fov - (this.fovS ?? fov)) * (dt ? 1 - Math.exp(-dt * 7) : 1); C.fov = 2 * Math.atan(Math.tan(clamp(this.fovS, 24, 140) * Math.PI / 360) / this.sb.guns.zoom) * 180 / Math.PI; C.updateProjectionMatrix(); this.dirOf(C);
    if (dt > 0) { const e = (this._eu ||= new THREE.Euler(0, 0, 0, 'YXZ')).setFromQuaternion(C.quaternion, 'YXZ'); let dy = e.y - pyaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const m = (this.move ||= V()), k = Math.min(1, dt * 10), sp = this.car ? Math.abs(this.car.drive.speed) / 30 : (this.walker.speed || 0) / 14; m.x += (clamp(dy / dt * 0.12, -0.5, 0.5) - m.x) * k; m.y += (clamp((e.x - ppitch) / dt * -0.12, -0.5, 0.5) - m.y) * k; m.z += (Math.min(1, sp) - m.z) * k; this._cy = e.y; this._cp = e.x; }
  }
  dirOf(C) { (this.fwd ||= V()).set(0, 0, -1).applyQuaternion(C.quaternion); }
  camHit(o, d, L, ex) { const { R, world } = this.phys, h = world.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, d, new R.Ball(0.2), 0, L, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, ex); const D = Math.max(0.35, h ? h.time_of_impact ?? h.timeOfImpact ?? L : L); this.camD = D < (this.camD ?? L) ? D : (this.camD ?? L) + (D - (this.camD ?? L)) * 0.08; return Math.min(L, this.camD); }
  menuCamera(dt) { this.attractT += dt; const C = this.camera, t = this.attractT, i = Math.floor(t / 15) % 4, k = (t % 15) / 15, sh = [[-50, 1.9, 40, 0, 9], [52.5, 2.2, -95, 0.08, 10], [50, 7, 196, 0.02, 12], [-148, 2.4, 60, -0.1, 8]][i]; C.position.set(sh[0], sh[1], sh[2] - k * sh[4] * 1.6); C.rotation.set(0.1, sh[3] - k * 0.05, 0, 'YXZ'); C.fov = 62; C.updateProjectionMatrix(); this.cab.visible = false; this.dirOf(C); (this.move ||= V()).set(0, 0, 0.1); if (i !== this.shot) { this.shot = i; this.trip.dose = 0.75; this.trip.loadPreset(BUILTIN[[0, 1, 3, 5][i]]); } }
  lampUpdate() { const L = this.lamp, c = this.car, on = c && c.light && !this.pipe.off; L.intensity = on ? 260 * (1 - Math.min(1, (c.dmg?.lat.total || 0) * 9)) : 0; if (on) { L.position.set(0, 0.85, -c.spec.L / 2 - 0.1).applyQuaternion(c.quat).add(c.pos); L.target.position.set(0, -0.9, -22).applyQuaternion(c.quat).add(c.pos); L.target.updateMatrixWorld(); } }
  sheltered() { const p = this.camera.position, { R, world } = this.phys, h = world.castRay(new R.Ray({ x: p.x, y: p.y + 0.3, z: p.z }, { x: 0, y: 1, z: 0 }), 60, true, R.QueryFilterFlags.ONLY_FIXED); return !!h; }
  soundUpdate(dt) {
    const a = this.audio; if (!a.ready) return; const w = this.walker, p = this.camera.position; if (!this.car && this.playing && w.grounded) { this.stepAt = (this.stepAt || 0) + (w.speed || 0) * dt; const len = w.speed > 4 ? 1.75 : 1.25; if (this.stepAt > len) { this.stepAt = 0; this.foot = -(this.foot || 1); const q = w.pos, park = inPark(q.x, q.z, -5) && Math.abs(q.x) > 2.6 && ![0, 50, 100].some((z) => Math.abs(q.z - z) < 2.1), wood = q.x > -129 && q.x < -71 && Math.abs(q.z) < 22; a.step(park ? 'grass' : wood ? 'wood' : 'hard', w.speed > 4 ? 1 : 0.6, this.foot); } if (w.jumped) { w.jumped = false; a.step('hard', 0.5, 0); } }
    const tr = this.fleet.cars.filter((c) => c.mode === 'traffic').map((c) => ({ c, d: c.pos.distanceToSquared(p) })).sort((x, y) => x.d - y.d).slice(0, 4); a.update(dt || 0.016, { cam: p, forward: this.fwd, drive: this.car?.drive, near: tr.filter((x) => x.d < 6400).map((x) => x.c), traffic: 1, night: U.uNight.value, rain: this.sky.cur.rain || 0, wet: U.uWet.value, wind: U.uWind.value, height: p.y, inside: this.inside, trip: this.trip.sober ? 0 : this.trip.level * 1.4, green: inPark(p.x, p.z, 60) ? 1 : 0.35, menu: !this.playing });
  }
  draw(dt) {
    const T = this.trip, g = this.settings.gfx, all = T.live.fold.out > 0.001 || T.live.scale.out > 0.05, extra = T.bigWarp ? 70 : T.anyWarp ? 12 : 0; if (this._all !== all || this._ex !== extra) { this._all = all; this._ex = extra; for (const m of [...this.city.chunks, ...this.city.instanced]) { m.frustumCulled = !all; const s = m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere; s.radius = m.userData.baseRadius + extra; } }
    this.camera.updateMatrixWorld(); this.fleet.draw(this.camera, all, g.draw, this.car && this.carView === 'cockpit' ? this.car : null); this.people.draw(this.camera, 60 + 110 * g.crowd); const far = g.draw + 260; for (const m of this.city.instanced) m.visible = this.camera.position.distanceTo(m.boundingSphere.center) < far + m.boundingSphere.radius;
    const r = this.renderer; r.info.reset(); const hu = this.sky.night; this.pipe.render(this.scene, this.camera, { sky: this.sky, dt: dt || 0.0001, time: this.time, move: this.move || V(), blur: dt > 0 ? (this.playing ? Math.min(1, 0.016 / Math.max(dt, 0.004)) * 0.75 : 0) : 0, keep: this.car ? (this.carView === 'cockpit' ? 1.8 : 9) : this.view === 'third' ? 4 : 0.8, exposure: this.env.brightness * (0.92 + hu * 0.65 + this.sky.low * this.sky.day * 0.45) });
  }
}
export { CAR_IDS, CARS, WEATHERS, SKIES, BUILTIN, signal };
