import * as THREE from 'three';
import { cleanEffects } from '../trip/engine.js';
import { envDefaults } from '../world/sky.js';
import { cleanInv, invDefaults, SUBSTANCES, ITEMS } from '../play/items.js';
import { groundAt } from '../play/combat.js';
import { ROOM, BETWEEN, DOOR, lap } from './places.js';
import { CHAPTERS } from './chapters.js';
import { progress, opened } from './progress.js';
import { Geo } from '../core/geo.js';
import { looseMaterial } from '../core/materials.js';

const STOP = Symbol('stop'), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const PARK = { x: 2.5, z: 60 };
/** Everything Mirrow sells. It is all five dollars; the story says why. */
export const PRICE = 5;
export const SHELVES = [['To swallow', ['lsd', 'shrooms', 'pill', 'mescaline', 'brownie', 'tea', 'bars', 'lean', 'down', 'fent', 'twocb', 'pcp', 'study']], ['To smoke or sniff', ['opium', 'crack', 'salvia', 'joint', 'blunt', 'cigarette', 'dmt', 'coke', 'ketamine', 'meth', 'nitrous', 'bong', 'pipe', 'vape', 'wheezepink', 'wheezemango', 'pufferpink', 'puffergrape', 'yart', 'yartpen', 'cart', 'papers']], ['From the bottom of the bag', ['naloxone', 'pistol', 'machete', 'shotgun', 'grenade', 'molotov']]];

/** Story Mode. Chapters are lists of steps; every step is a function that waits for things to happen in the city. Dying or loading starts the current step again with whatever you carried into it. */
export class Story {
  /** Which book this is, and where its save lives. Dealer Mode is a second book run by the same engine. */
  get book() { return CHAPTERS; } get slot() { return 'story'; }
  constructor(g) { this.g = g; this.on = false; this.run = 0; this.waits = []; this.uses = []; this.folk = []; this.props = []; this.vans = []; this.st = null; this.talk = null; this.aim = null; this.t = 0; const b = g.sb.body, sober = g.trip.onSober; const was = b.onTake; b.onTake = (id, dose) => { was?.(id, dose); if (this.on && dose > 0.3) this.took.push(id); }; g.trip.onSober = () => { sober?.(); this.pin = null; }; this.took = []; }
  get home() { return this.g.home; } get mirrow() { return this.g.people.wizards[0]; } get money() { return this.st?.money || 0; }
  get chapter() { return this.book[this.st?.ch]; }

  // ── Starting, stopping, saving
  /** Whether chapter i can be played yet. */
  can(i) { return opened(this.book, i, this.g.saves[this.slot], this.g.settings.unlock[this.slot]); }
  begin(ch = 0) { const C = CHAPTERS[ch]; this.open({ v: 4, ch, s: 0, done: this.g.saves.story?.done || {}, money: C.money || 0, inv: { ...invDefaults(), ...this.pack(C.kit) }, flags: ch > 1 ? { shop: true, pockets: true } : {} }); }
  /** Older saves. Version 1 had no tickets and version 2 no errands: later chapters moved along, and everything already finished still counts. */
  static upgrade(s) { s = Story.upgrade1(s); if (s?.v === 2) { const on = (c) => (c >= 6 ? c + 6 : c); s = { ...s, v: 3, ch: on(s.ch), top: on(s.top || 0) }; } return s?.v === 3 ? { ...progress(s, 'story', CHAPTERS), v: 4 } : s; }
  static upgrade1(s) { if (s?.v !== 1) return s; const n = 10, end = s.ch >= 8 || s.flags?.done; return { ...s, v: 2, ch: end ? 8 + n : s.ch, s: s.ch === 7 ? 0 : s.s, top: end ? 7 + n : s.top }; }
  resume() { const s = this.g.saves.story; if (s) this.open(s); else this.begin(0); }
  pack(kit = []) { const v = invDefaults(); for (const [id, n] of kit) { const i = v.cells.indexOf(null), d = ITEMS[id]; v.cells[i] = id; v.have[id] = n; if (d.cls === 'gun') { v.have[id] = 1; v.mag[id] = d.mag; v.ammo[id] = d.mag * n; } } return v; }
  open(st) { const g = this.g, was = g.story?.on; if (g.story !== this) { g.story?.stop(); g.story = this; } g.trade.part(!was && g.started && g.mode !== 'menu'); g.leaveCar(true); g.trip.effects = cleanEffects({}); g.trip.presetId = 'custom'; g.trip.presetName = 'Clear sight'; g.trip.edited = false; g.trip.dose = 1; g.trip.normalVision(); for (const l of Object.values(g.trip.live)) l.i = 0; g.trip.changed('preset'); g.view = 'first'; g.started = true; this.on = true; this.st = { v: 4, ch: 0, s: 0, done: {}, money: 0, flags: {}, ...structuredClone(st) }; delete this.st.date; this.cp = structuredClone(this.st); g.sb.reset(); this.again(); }
  /** Back to the start of the current step. */
  again() { const g = this.g; this.halt(); this.st = structuredClone(this.cp); g.sb.peace(); g.sb.fires = []; g.sb.body.clear(); g.sb.hp = 100; g.sb.guns.inv = cleanInv(structuredClone(this.st.inv)); g.sb.guns.away = false; g.sb.guns.fresh(); g.home.haze = 0; g.home.clear(); this.cast(); g.setMode('play'); this.go(true); }
  keep() { this.cp = structuredClone({ ...this.st, inv: this.g.sb.guns.inv }); this.g.saves[this.slot] = { ...structuredClone(this.cp), date: Date.now() }; return this.g.writeSaves(); }
  /** Purchases survive leaving; where you are in the chapter is the last step reached. */
  save() { if (!this.on) return; this.cp.money = this.st.money; this.cp.inv = structuredClone(this.g.sb.guns.inv); this.cp.flags = structuredClone(this.st.flags); this.g.saves[this.slot] = { ...structuredClone(this.cp), date: Date.now() }; return this.g.writeSaves(); }
  halt() { this.g.trade?.close(true); this.run++; const w = this.waits; this.waits = []; for (const x of w) x.no(STOP); this.talk = null; this.shopping = null; this.card = null; this.aim = this.target = this.locked = this.pin = this.face = this.quiet = this.clock = this.boss = this.fall = this.oddly = this.real = null; this.undo?.(); this.undo = null; this.uses = []; this.took = []; const g = this.g; g.people.folk = this.folk = []; this.float = null; for (const m of this.props) { if (m.solid) g.phys.world.removeCollider(m.solid, false); g.scene.remove(m); m.geometry.dispose(); } this.props = []; if (this.ride) { if (this.ride !== g.car) g.fleet.remove(this.ride); this.ride = null; } for (const c of this.vans) if (c !== g.car) g.fleet.remove(c); this.vans = []; g.forest.exit(); if (g.mover) { g.mover = null; g.walker.enable(true); } Object.assign(g.home, { lamp: null, odd: null, words: null, onEye: null }); g.home.quiet = false; g.home.eyes = []; g.home.P.hidden.visible = false; g.home.through = null; g.sb.gore.force = null; g.sb.combat.clear('double'); g.emit('tale'); }
  stop() { this.unlocked = false; if (!this.on) return; this.save(); this.halt(); this.on = false; const g = this.g; g.home.haze = 0; g.home.clear(); if (g.home.at) g.home.put('street'); g.people.player.kind = 'p1'; g.people.player.dye.set('#5b6672'); for (const w of g.people.wizards) { w.gone = false; w.show = true; w.ghost = 0; g.people.settle(w); } g.emit('tale'); }
  cast() { const W = this.g.people.wizards; W.forEach((w, i) => { const here = i === 0 && !this.st.flags.done; w.gone = !here; w.show = here; w.moved = false; w.rest = 0; w.ghost = 0; }); this.park(); const P = this.g.people.player; P.kind = this.st.flags.robe && this.st.flags.done ? 'w1' : 'p1'; P.dye.set(P.kind === 'w1' ? '#7a3fd0' : '#5b6672'); }
  park() { const w = this.mirrow; w.pos.set(PARK.x, groundAt(PARK.x, PARK.z), PARK.z); }
  place(at) {
    const g = this.g; if (at !== 'forest') g.forest.exit(); if (at !== 'sky' && g.mover === this.fall && this.fall) { g.mover = this.fall = null; g.walker.enable(true); }
    if (at === 'forest') { g.home.stand(); g.forest.enter({ power: 0.4, wood: 1, quiet: true }); g.home.where(); return; }
    if (at === 'roof') { g.leaveCar(true); g.home.stand(); g.phys.stream(100, -9); g.walker.teleport(100, 188.2, -9); g.yaw = 0; g.pitch = 0.05; g.home.where(); return; }
    if (at === 'sky') { g.leaveCar(true); g.home.stand(); g.walker.teleport(0, 2350, 50); g.walker.enable(false); g.yaw = 0; g.pitch = -1.15; g.home.where(); g.mover = this.fall = { fast: true, step: (dt, inp, yaw) => { const w = g.walker, v = w.vel, l = Math.hypot(inp.x, inp.y) || 1, s = Math.sin(yaw), c = Math.cos(yaw), k = 1 - Math.exp(-dt * 3.2); v.x += (((inp.x * c - inp.y * s) / l) * 16 - v.x) * k; v.z += (((-inp.x * s - inp.y * c) / l) * 16 - v.z) * k; v.y = -30; w.prev.copy(w.pos); w.pos.addScaledVector(v, dt); w.pos.x = Math.max(-60, Math.min(60, w.pos.x)); w.pos.z = Math.max(-10, Math.min(110, w.pos.z)); w.grounded = false; w.speed = 0; w.body.setNextKinematicTranslation({ x: w.pos.x, y: w.pos.y + 0.9, z: w.pos.z }); } }; return; }
    if (at === 'room' || at === 'between') g.home.put(at); else { const p = at === 'door' ? [DOOR.x - 1.6, DOOR.z, Math.PI / 2] : at || [38, 20, Math.PI / 2]; g.leaveCar(true); g.home.stand(); g.phys.stream(p[0], p[1]); g.walker.teleport(p[0], groundAt(p[0], p[1]) + 0.05, p[1]); g.yaw = p[2]; g.pitch = 0; g.home.where(); }
  }
  dress(C) { const g = this.g; g.env = { ...envDefaults(), flow: false, hour: C.hour, clouds: C.clouds ?? 0.4, fog: C.fog ?? 0.1, rain: C.rain || 0 }; g.home.sky = null; if (g.home.at === 'between') g.home.at = 'room'; g.sky.first = undefined; }
  async go(fresh) {
    const id = this.run, g = this.g; try { if (this.st.ch >= this.book.length) { this.dress({ hour: 17 }); this.place(); } while (this.st.ch < this.book.length) { const C = this.chapter, S = this.st, step = C.steps[S.s]; if (S.s === 0 || fresh) { const set = () => { this.dress(C); this.place(step.at || C.at); }; if (S.s === 0) await this.title(C, set); else set(); } fresh = false; this.keep(); await step.run(this); if (id !== this.run) return; this.clean(); S.s++; if (S.s >= C.steps.length) { S.done[C.title] = true; S.ch++; S.s = 0; } } this.roam(); } catch (e) { if (e !== STOP) { console.error(e); g.halt = true; g.emit('crash', e); } }
  }
  clean() { this.aim = this.target = this.locked = this.clock = this.pin = null; this.uses = []; this.took = []; this.g.emit('tale'); }
  /** After the last chapter the city stays open, with the shop. */
  roam() { this.st.flags.done = true; if (this.g.home.sky) this.g.home.sky = null; this.g.env.flow = true; this.quiet = false; this.keep(); this.goal(null); if (this.st.flags.robe) return; const w = this.mirrow, G = new Geo(), y = groundAt(PARK.x, PARK.z); w.gone = true; w.show = false; G.mid = [PARK.x, y + 0.2, PARK.z]; G.set({ color: '#4b2f6e', rough: 0.95 }).sphere(PARK.x, y + 0.2, PARK.z, 0.3, 16, 0.75); G.set({ color: '#7a3fd0', rough: 0.9 }).tube([PARK.x + 0.5, y, PARK.z], [PARK.x + 0.5, y + 0.03, PARK.z], 0.27, 0.27, 20).tube([PARK.x + 0.5, y + 0.03, PARK.z], [PARK.x + 0.56, y + 0.42, PARK.z], 0.14, 0.015, 16); const m = new THREE.Mesh(G.build(), looseMaterial()); m.castShadow = true; m.frustumCulled = false; this.g.scene.add(m); this.props.push(m); }

  // ── What chapters are written with. Each of these gives up quietly when the story is stopped or restarted.
  hold(x) { return new Promise((ok, no) => this.waits.push({ ...x, ok, no })); }
  until(test) { return this.hold({ test }); }
  wait(s) { return this.hold({ left: s }); }
  async say(who, text, choices = null) { const g = this.g; if (g.mode !== 'talk') g.setMode('talk'); const v = await new Promise((ok, no) => { const w = { ok, no }; this.waits.push(w); this.talk = { who, text, choices, done: (n) => { if (!this.talk) return; this.talk = null; this.waits.splice(this.waits.indexOf(w), 1); ok(n); } }; g.emit('tale'); }); return v; }
  /** A run of lines from one person: strings, or [speaker, line]. */
  async lines(who, ...l) { for (const x of l) await (Array.isArray(x) ? this.say(...x) : this.say(who, x)); }
  close() { this.talk = null; this.face = null; if (this.g.mode === 'talk') this.g.setMode('play'); this.g.emit('tale'); }
  async title(C, fn) { const g = this.g; g.setMode('talk'); this.card = { n: this.book.indexOf(C) + 1, title: C.title }; g.emit('tale'); await this.wait(0.7); fn(); await this.wait(2.6); this.card = null; g.emit('tale'); this.close(); }
  async black(fn) { let done = false; this.g.fade(() => { fn(); done = true; }); await this.until(() => done); await this.wait(0.4); }
  goal(text, at = null, ticks = null) { this.aim = text ? { text, ticks } : null; this.target = at; this.g.emit('tale'); }
  /** A line nobody is seen to say. */
  whisper(text, s = 4.2) { this.g.emit('caption', text, s * 1000); return this.wait(s); }
  need(id, n = 1) { const G = this.g.sb.guns, have = G.inv.have[id] || 0; if (ITEMS[id].cls === 'gun') { if (!have) G.give(id); else if ((G.inv.ammo[id] || 0) < ITEMS[id].mag * 2) G.inv.ammo[id] = ITEMS[id].mag * 4; } else if (have < n) G.give(id, n - have); }
  gift(id, n = 1) { this.g.sb.guns.give(id, n); }
  pay(n, why) { if (n > 0) n = Math.round(n * this.g.trade.rate); this.st.money += n; this.g.audio.chime(); this.g.emit('toast', `${n > 0 ? '+' : '−'}$${Math.abs(n)}${why ? ', ' + why : ''}`); this.g.emit('tale'); }
  /** Waits until the player walks up to somewhere and presses the use key. */
  async use(at, text, r = 2.4) { const u = { at, r, text }; this.uses.push(u); try { await new Promise((ok, no) => { const w = { ok, no }; this.waits.push(w); u.go = () => { this.waits.splice(this.waits.indexOf(w), 1); ok(); }; }); } finally { this.uses = this.uses.filter((x) => x !== u); } }
  /** Walk to Mirrow and speak to him. */
  async meet(goal) { const w = this.mirrow; this.goal(goal, { get x() { return w.pos.x; }, get z() { return w.pos.z; }, y: 2.3 }); await this.use(w.pos, 'Talk to Mirrow', 2.9); this.goal(null); this.face = w; }
  person(kind, x, z, yaw, o = {}) { const p = this.g.people.make(kind); Object.assign(p, { move: 0, texts: false, yaw, h: 1, act: null }, o); p.pos.set(x, o.y ?? groundAt(x, z), z); if (p.sit) lap(p); this.folk.push(p); return p; }
  ghost(kind, x, z, o = {}) { return this.home.figure(kind, V(ROOM.x + x, ROOM.y, ROOM.z + z), { scripted: true, keep: true, life: 1e6, ...o }); }
  double(o = {}) { return { dye: this.g.people.player.dye.clone(), ...o }; }
  /** The gang on its corner, however many times they have been beaten before. */
  crew(i) { const G = this.g.sb.gangs, c = G.crews[i]; G.clear(c); c.moved = false; G.corner(c); G.spawn(c); c.keep = true; c.rest = 1e9; return c; }
  left(list) { return list.filter((p) => p.hp > 0 && !p.gone).length; }

  // ── The shop, and Mirrow between chapters
  /** The thing to use that is closest, when several are within reach. */
  within(p) { const far = (u) => Math.hypot(p.x - u.at.x, p.z - u.at.z), u = this.uses.filter((q) => far(q) < q.r && Math.abs(p.y - (q.at.y ?? p.y)) < 2.4).sort((a, b) => far(a) - far(b))[0]; return u ? { text: u.text, go: u.go } : null; }
  prompt(p) { const u = this.within(p); if (u) return u; const w = this.mirrow; if (!w.gone && Math.hypot(p.x - w.pos.x, p.z - w.pos.z) < 2.9 && Math.abs(p.y - w.pos.y) < 2) return { text: this.st.flags.shop ? 'Buy from Mirrow' : 'Talk to Mirrow', go: () => this.chat() }; return this.st.flags.done && Math.hypot(p.x - PARK.x, p.z - PARK.z) < 3 ? { text: this.st.flags.robe ? 'Reach into your sleeves' : 'Look in the bag he left', go: () => this.shop() } : null; }
  async chat() { try { this.face = this.mirrow; if (this.st.flags.shop) { this.shop(); return; } await this.say('Mirrow', ['“Go on. It keeps.”', '“You know where you’re going. You always do.”', '“Walk. I’ll be here. I am always here.”'][Math.floor(Math.random() * 3)]); this.close(); } catch (e) { if (e !== STOP) throw e; } }
  shop() { this.shopping = { done: () => { this.shopping = null; this.g.emit('tale'); this.close(); this.save(); } }; this.g.setMode('talk'); this.g.emit('tale'); }
  buy(id) { if (this.st.money < PRICE) return false; const G = this.g.sb.guns, n = { cigarette: 10, joint: 3, blunt: 2, grenade: 2, molotov: 2, nitrous: 3, cart: 2 }[id] || 1; if (ITEMS[id].cls !== 'gun' && ['bong', 'pipe', 'vape', 'wheezepink', 'wheezemango', 'pufferpink', 'puffergrape', 'yart', 'yartpen', 'papers', 'machete'].includes(id) && G.inv.have[id]) return null; this.st.money -= PRICE; G.give(id, n); this.st.flags.bought = (this.st.flags.bought || 0) + 1; this.g.audio.chime(); return true; }
  /** Someone from a gang is dead: whatever was in their pockets is yours. */
  loot() { if (this.on && this.st.flags.pockets) { this.st.money += Math.round(PRICE * this.g.trade.rate); this.g.emit('tale'); } }

  update(dt) {
    if (!this.on) return; const g = this.g, f = g.focus, w = this.mirrow; this.t += dt; if (!w.gone && Math.hypot(w.pos.x - PARK.x, w.pos.z - PARK.z) > 0.2) this.park();
    if (this.pin) { const b = g.sb.body, T = b.taken.filter((t) => t.id === this.pin), on = SUBSTANCES[this.pin].on; if (!T.length) { b.take(this.pin, 1); b.taken.at(-1).t = on; } else for (const t of T) t.t = Math.min(Math.max(t.t, Math.min(on, t.t + dt * 8)), on + 2); }
    for (const p of this.folk) { const near = Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < 6, a = Math.atan2(-(f.x - p.pos.x), -(f.z - p.pos.z)) - p.yaw, d = Math.atan2(Math.sin(a), Math.cos(a)); if (!p.still) { p.look = near ? [Math.max(-0.9, Math.min(0.9, d)), 0.03] : null; if (near && !p.sit) p.yaw += d * Math.min(1, dt * 3); } p.talk = this.talk && this.face === p ? 0.9 : 0; }
    if (g.mode === 'talk' && this.face && !g.car) { const p = this.face.pos, h = (this.face.h || 1) * (this.face.sit ? 1.2 : 1.58), dx = p.x - g.camera.position.x, dz = p.z - g.camera.position.z, wy = Math.atan2(-dx, -dz) - g.yaw, k = 1 - Math.exp(-dt * 5); g.yaw += Math.atan2(Math.sin(wy), Math.cos(wy)) * k; g.pitch += (Math.atan2(p.y + h - g.camera.position.y, Math.hypot(dx, dz)) * 0.9 - g.pitch) * k; }
    if (this.clock) { this.clock.left -= dt; if (this.clock.left <= 0) { const c = this.clock; this.clock = null; c.over(); return; } }
    for (const x of [...this.waits]) { if (x.test ? x.test(dt) : x.left !== undefined && (x.left -= dt) <= 0) { const i = this.waits.indexOf(x); if (i >= 0) { this.waits.splice(i, 1); x.ok(); } } }
  }
}
export { ROOM, BETWEEN, DOOR };
