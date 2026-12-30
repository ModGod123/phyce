import * as THREE from 'three';
import { Story } from '../story/story.js';
import { envDefaults } from '../world/sky.js';
import { cleanInv, invDefaults } from '../play/items.js';
import { groundAt } from '../play/combat.js';
import { U, looseMaterial } from '../core/materials.js';
import { inPark, PARK as GREEN } from '../world/layout.js';
import { Craft } from '../play/goods.js';
import { DEN, SPOTS } from './den.js';
import { plant, caps, mothWing } from './plants.js';
import { TrimTable, PressTable } from './table.js';
import { NightRoll } from './nightroll.js';
import { Street } from './street.js';
import { itemGeometry } from '../play/items.js';
import { PRODUCTS, PEOPLE, CREW, SUPPLY, DRIFTERS, worth, verdict, mixIn, grow, crop, cleanDeal, rank, PINCH } from './goods.js';
import { ACTS } from './acts.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), any = (l) => l[Math.floor(Math.random() * l.length)], sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const YES = ['“Pleasure.”', '“Same time next week.”', '“You’re a good kid.”', '“I didn’t see you. You didn’t see me.”', '“Oh, that’s the good one.”'], NO = ['“For that I could buy a hat.”', '“Your grandmother would never.”', '“Try again. Lower.”', '“I’m tired, not stupid.”'], BYE = ['“Forget it. I’ll lie awake.”', '“I know somebody else.” They don’t.', '“Come back when you’ve calmed down.”'];
export { SUPPLY };

/** Dealer Mode: its own save, its own back room, and a story told between growing things and selling them. */
export class Dealer extends Story {
  get book() { return ACTS; } get slot() { return 'dealer'; }
  constructor(g) {
    super(g); this.trim = new TrimTable(g, this); this.press = new PressTable(g, this); this.roller = new NightRoll(g, this); this.street = new Street(this); this.people = PEOPLE; this.had = {}; this.stacks = {}; this.wings = null; this.pots = []; this.stood = {}; this.act = null; this.mat = looseMaterial(); this.live = new THREE.Group(); g.den.room.add(this.live);
    this.jug = this.piece((G) => { G.tb({ color: '#3f7a6a', metal: 0.4, rough: 0.35 }, [0, 0, 0], [0, 0.17, 0], 0.085, 0.075, 24); G.tb({ color: '#3f7a6a', metal: 0.4, rough: 0.35 }, [0.06, 0.04, 0], [0.25, 0.2, 0], 0.016, 0.011, 10); G.tb({ color: '#c9a040', metal: 0.8, rough: 0.3 }, [0.24, 0.19, 0], [0.27, 0.215, 0], 0.014, 0.034, 14); let p = null; for (let k = 0; k <= 10; k++) { const a = -1.4 + k * 0.28, q = [-0.07 - Math.cos(a) * 0.055, 0.1 + Math.sin(a) * 0.075, 0]; if (p) G.tb({ color: '#3f7a6a', metal: 0.4, rough: 0.35 }, p, q, 0.008, 0.008, 7); p = q; } }); this.jug.position.copy(SPOTS.pots[5]).add(V(0.75, -0.0, 0.1));
    this.sheet = this.piece((G) => { G.mid = [0, 0.5, 0]; G.set({ color: '#cfc6b2', rough: 1 }).grid((u, v) => { const a = u * 6.2832, r = 0.08 + 0.42 * v ** 0.8 * (1 + 0.09 * Math.sin(a * 7) * v), y = 1.55 * (1 - v ** 1.7) + 0.03; return [Math.cos(a) * r, y, Math.sin(a) * r]; }, 48, 14, [0, 1, 0.01, 1]); }); this.sheet.position.copy(SPOTS.old); this.oldie = this.piece(null, plant(1, 9, true)); this.oldie.position.copy(SPOTS.old);
    this.wings = [1, -1].map((s) => { const m = new THREE.InstancedMesh(mothWing(s).build(), this.mat, 36); m.frustumCulled = false; m.count = 0; this.live.add(m); return m; });
    const pool = g.trade.pool.clone(); pool.polygonOffset = false; pool.opacity = 0.4;
    // Porchlights come up in the park and under certain lamps
    this.beds = Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, r = 12 + (i % 5) * 7, x = THREE.MathUtils.clamp((GREEN.x0 + GREEN.x1) / 2 + Math.cos(a) * r, GREEN.x0 + 5, GREEN.x1 - 5), z = THREE.MathUtils.clamp((GREEN.z0 + GREEN.z1) / 2 + Math.sin(a) * r * 1.9, GREEN.z0 + 5, GREEN.z1 - 5); return { x, z, back: 0 }; }).filter((b) => inPark(b.x, b.z) && !g.city.colliders.some((c) => Math.abs(c.x - b.x) < c.w / 2 + 0.4 && Math.abs(c.z - b.z) < c.d / 2 + 0.4 && c.y < 1.5 && c.y + c.h > 0.4) && groundAt(b.x, b.z) > 0.1); for (const [i, b] of this.beds.entries()) { b.m = new THREE.Mesh(caps(i * 13).build(), this.mat); b.m.castShadow = true; b.m.visible = false; b.m.position.set(b.x, groundAt(b.x, b.z), b.z); const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), pool); glow.position.y = 0.075; b.m.add(glow); g.scene.add(b.m); }
  }
  piece(fn, ready = null) { const G = ready || new Craft(); if (!ready) fn(G); const m = new THREE.Mesh(G.build(), this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.live.add(m); return m; }

  // ── Starting, saving, losing
  begin(ch = 0) { const s = cleanDeal({ inv: invDefaults(), done: this.g.saves.dealer?.done, money: ACTS[ch].money ?? 40 }); s.ch = ch; for (let k = 0; k < ch; k++) ACTS[k].after?.(s); this.open(s); }
  resume() { const s = this.g.saves.dealer; if (s) this.open({ ...cleanDeal(s), inv: s.inv }); else this.begin(0); }
  open(st) { this.had = {}; this.opening = true; this.placed = false; this.raid = null; this.evT = 300; super.open({ ...cleanDeal(st), inv: st.inv }); }
  /** Being arrested or knocked out costs you some of what was on you. Nothing in the back room is touched. */
  again() { const st = this.st; if (!this.opening) { const c = Math.floor(st.money * 0.12); st.money -= c; for (const k in st.goods) st.goods[k].n = Math.ceil(st.goods[k].n * 0.7); st.inv = structuredClone(this.g.sb.guns.inv); this.cp = structuredClone(st); this.placed = false; if (c) setTimeout(() => this.on && this.g.emit('toast', `−$${c}, and some of the bags`), 2600); } this.opening = false; this.raid = null; this.had = {}; super.again(); this.sync(); }
  /** Back to the start of the step without paying for it. */
  retry(why) { this.opening = true; this.placed = false; this.again(); if (why) this.g.emit('toast', why, 4500); }
  keep() { this.st.hour = this.g.env.hour; return super.keep(); }
  save() { if (!this.on) return; const { ch, s } = this.cp; this.st.hour = this.g.env.hour; this.cp = structuredClone({ ...this.st, ch, s, inv: this.g.sb.guns.inv }); this.g.saves.dealer = { ...structuredClone(this.cp), date: Date.now() }; return this.g.writeSaves(); }
  halt() { super.halt(); this.street.clear(); this.rough = null; this.stood = {}; this.act = null; this.dealing = this.page = this.hand = null; this.busyRoom = false; if (this.raid) { this.raid = null; } }
  stop() { const was = this.on; super.stop(); this.street.clear(); if (!was) return; for (const b of this.beds) b.m.visible = false; for (const c of this.g.sb.gangs.crews) { c.keep = false; c.rest = 0; } }
  cast() { for (const w of this.g.people.wizards) { w.gone = true; w.show = false; } const P = this.g.people.player; P.kind = 'p1'; P.dye.set('#3f6a5a'); }
  park() {} loot() { if (this.on) { this.st.money += 4; this.g.emit('tale'); } }
  place(at) { const g = this.g; if (at === 'den' || (at === undefined && !this.placed)) { this.placed = true; g.forest.exit(); g.leaveCar(true); g.home.stand(); this.put(true); return; } this.placed = true; if (at !== undefined) super.place(at); }
  put(inside) { const g = this.g, D = g.den.door, p = inside ? SPOTS.enter : V(D.x, D.y, D.z); g.phys.stream(p.x, p.z); g.walker.teleport(p.x, p.y + 0.04, p.z); g.yaw = inside ? -Math.PI / 2 : D.ry + Math.PI; g.pitch = 0; g.eyeY = p.y; g.home.where(); }
  dress(C) { const g = this.g; if (this.dressed !== this.run) { this.dressed = this.run; g.env = { ...envDefaults(), flow: true, hour: this.st.hour ?? 19, clouds: 0.35, fog: 0.1 }; g.sky.first = undefined; } if (C.hour !== undefined && this.st.s === 0) g.env.hour = C.hour; }
  clean() { super.clean(); this.quiet = this.lit = this.out = false; this.locked = null; }
  roam() { this.st.flags.done = true; this.quiet = false; this.keep(); this.goal(null); }

  // ── What the acts are written with
  /** A phone call. It finds you wherever you are. */
  async call(who, ...l) { this.g.audio.chime(); this.g.emit('toast', `${who} is calling`, 2200); await this.wait(1.1); await this.lines(who, ...l); this.close(); }
  /** Nobody interrupts you with your hands full: talk waits until you have left the bench, the map or the ledger. */
  async say(...a) { if (this.g.mode !== 'talk' || this.dealing || this.page || this.hand) await this.until(() => this.g.mode === 'play' && !this.act); return super.say(...a); }
  /** Counts something from the moment this step first began, however many times it is replayed. */
  tally(k) { const f = this.st.flags, id = `n${this.st.ch}.${this.st.s}.${k}`; f[id] ??= this.st.count[k] || 0; return () => Math.floor((this.st.count[k] || 0) - f[id]); }
  async reach(k, n, text, at = null) { const got = this.tally(k); this.goal(() => `${text}: ${Math.min(n, got())} of ${n}`, at); await this.until(() => got() >= n); this.goal(null); }
  /** A target that means the back room: its door from the street, the spot itself once you are in. */
  inDen(p) { const g = this.g, D = g.den.door; return { get x() { return g.home.at === 'den' ? p.x : D.x; }, get z() { return g.home.at === 'den' ? p.z : D.z; }, get y() { return g.home.at === 'den' ? p.y + 0.6 : 2.4; } }; }
  /** The nearest shopfront pavement to a point that nobody else is using. */
  front(x, z) { const g = this.g, f = g.city.fronts.filter((q) => !g.stores.doors.some((d) => Math.hypot(d.x - q.x, d.z - q.z) < 9) && Math.hypot(q.x - g.den.door.x, q.z - g.den.door.z) > 14).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; return { x: f.x + Math.sin(f.ry) * 1.7, z: f.z + Math.cos(f.ry) * 1.7, yaw: f.ry + Math.PI }; }
  /** Trouble: n people who mean it, in a ring round a point. */
  squad(at, n, o = {}) { const g = this.g, arms = o.arms || ['bat', 'pistol', 'knife', 'pistol', 'smg', 'bat'], list = []; for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + (o.turn || 0.4), r = (o.r || 11) + (k % 3) * 1.6, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, p = g.sb.combat.add((o.kinds || ['g1', 'g3', 'g2'])[k % (o.kinds?.length || 3)], x, z, { team: 'double', weapon: arms[k % arms.length], dye: o.dye || '#2b2b33', hp: o.hp || 95, acc: o.acc ?? 0.32, yaw: Math.atan2(x - at.x, z - at.z) }); p.mind.mad = p.mind.out = !o.calm; list.push(p); } return list; }
  arm(...l) { for (const [id, n] of l) { this.need(id); const v = this.g.sb.guns.inv; if (n && (v.ammo[id] || 0) < n) v.ammo[id] = n; } }
  async dark(h) { await this.black(() => { this.g.env.hour = h; }); }

  /** Goods are things in your bag. Smoke, drop or pick one up and the count follows; sell, trim or roll and the bag follows. */
  sync() {
    const v = this.g.sb.guns.inv, G = this.st.goods, H = this.had; let told = false; for (const k in G) {
      const n = v.have[k] || 0; if (H[k] !== undefined && n !== H[k]) { if (n < H[k]) this.st.count.smoked += H[k] - n; else if (!G[k].n) G[k].q = 0.6; G[k].n = Math.max(0, G[k].n + n - H[k]); if (!G[k].n) G[k].q = 0; } const want = Math.min(999, G[k].n); if (want === n) { H[k] = n; continue; }
      if (want) { if (!v.cells.includes(k)) { let i = v.cells.findIndex((c, j) => !c && j !== v.sel); if (i < 0) i = v.cells.indexOf(null); if (i < 0) continue; v.cells[i] = k; } v.have[k] = want; } else { delete v.have[k]; const i = v.cells.indexOf(k); if (i >= 0) { v.cells[i] = null; if (i === v.sel) this.g.sb.guns.fresh(); } } H[k] = want; told = true;
    } if (told) this.g.emit('inv');
  }

  // ── The bench
  start(kind, i, len) { if (this.act) return; const g = this.g; this.act = { kind, i, t: 0, len }; g.sb.guns.gesture = { kind: 'take', t: 0 }; g.audio.whoosh(); }
  /** Hands on a pot: a can tipped over it, seed pressed in, or a cut that takes the whole plant. */
  working(dt) {
    const A = this.act; if (!A) return; const g = this.g, st = this.st, pot = st.pots[A.i], at = SPOTS.pots[A.i], was = A.t; A.t += dt; const k = A.t / A.len, mid = (q) => was < A.len * q && A.t >= A.len * q;
    if (A.kind === 'water') { const u = Math.sin(Math.min(1, k) * Math.PI); this.jug.position.lerpVectors(this.jug0 ||= this.jug.position.clone(), V(at.x - 0.3, at.y + 0.75, at.z + 0.12), sm(u * 1.6)); this.jug.rotation.z = -0.75 * sm((u - 0.45) * 2.4); if (u > 0.72) { pot.w = Math.min(1, pot.w + dt * 1.5); for (let q = 0; q < 3; q++) g.parts.puff(at.x - 0.05 + (Math.random() - 0.5) * 0.12, at.y + 0.72, at.z + 0.1 + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.15, -0.6, (Math.random() - 0.5) * 0.15, 0.006, 0.6, 0.45, 0, 3, 0); if (!(this.drip > A.t)) { this.drip = A.t + 0.09; g.audio.hit('steps', 2600 + Math.random() * 900, 2, 0.05, 0.22); } } if (k >= 1) { pot.w = Math.max(pot.w, 0.95); this.jug.position.copy(this.jug0); this.jug.rotation.z = 0; this.jug0 = null; } }
    else if (A.kind === 'seed') { if (mid(0.5)) { const old = !st.seeds || (st.flags.cuttings > 0 && A.old); if (old) st.flags.cuttings--; else st.seeds--; Object.assign(pot, { crop: old ? 'old' : 'nightjar', g: 0.001, w: 0.12, care: 0 }); if (st.flags.quick) { pot.fast = 9; st.flags.quick = false; } else delete pot.fast; g.audio.hit('steps', 700, 0.8, 0.12, 0.8); for (let q = 0; q < 8; q++) g.parts.puff(at.x, at.y + 0.28, at.z, (Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4, 0.02, 0.25, 0.6, 0, 1.5, 1); } }
    else if (A.kind === 'cut' && mid(0.55)) { const c = crop(pot, st.up); st.raw = mixIn(st.raw, c.n, c.q); st.count.cut += c.n; st.pots[A.i] = { crop: null, g: 0, w: 0, care: 0 }; g.audio.hit('steps', 3800, 2, 0.06, 1); g.sb.sparkle(V(at.x, at.y + 0.8, at.z), 14); g.emit('toast', `${c.n} leaves cut. Quality ${Math.round(c.q * 100)}%`, 3200); this.save(); }
    else if (A.kind === 'pinch' && mid(0.5)) { pot.pinch = 1; g.audio.hit('steps', 3600, 2, 0.05, 0.7); for (let q = 0; q < 7; q++) g.parts.puff(at.x + (Math.random() - 0.5) * 0.2, at.y + 0.5, at.z, (Math.random() - 0.5) * 0.4, 0.2, 0.2, 0.012, 0.35, 0.6, 0, 1.5, 1); g.emit('caption', 'Two small shoots come away. The rest will thank you for it.', 2600); this.save(); }
    else if (A.kind === 'feed' && mid(0.5)) { st.feed--; pot.fed = 1; g.audio.hit('steps', 1200, 0.8, 0.16, 0.7); for (let q = 0; q < 10; q++) g.parts.puff(at.x + (Math.random() - 0.5) * 0.14, at.y + 0.42, at.z + (Math.random() - 0.5) * 0.14, 0, -0.5, 0, 0.01, 0.7, 0.5, 0, 2, 0); this.save(); }
    else if (A.kind === 'shoo') { if (mid(0.25) || mid(0.6)) { g.audio.whoosh(); pot.bug = Math.max(0, pot.bug - 0.5); } if (k >= 1) { pot.bug = 0; this.save(); } }
    if (k >= 1) this.act = null;
  }
  look() {
    const st = this.st, L = this.g.den.lamps.children; if (L[0]) { L[0].visible = !st.up.lamp && !this.out; L[1].visible = !!st.up.lamp && !this.out; } this.sheet.visible = !st.flags.oldlady; this.oldie.visible = !!st.flags.oldlady; this.oldie.rotation.z = 0.008 * Math.sin(this.t * 0.8);
    for (let i = 0; i < 6; i++) { const p = st.pots[i], dry = p?.crop && p.w < 0.12 ? 1 : p?.w < 0.3 ? 0.4 : 0, key = p ? `${p.crop}|${Math.ceil(p.g * 14)}|${p.crop ? dry : 0}` : 'none'; let m = this.pots[i]; if (!m) { m = this.pots[i] = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.copy(SPOTS.pots[i]); this.live.add(m); } m.visible = !!p; if (p && m.userData.key !== key) { m.userData.key = key; m.geometry.dispose(); m.geometry = plant(p.crop ? Math.ceil(p.g * 14) / 14 : 0, i + 2, p.crop === 'old', dry).build(); m.scale.setScalar(0.86); m.userData.pop = 1; } m.userData.pop = Math.max(0, (m.userData.pop || 0) - 0.05); const A = this.act?.i === i ? this.act : null, shake = ['shoo', 'pinch', 'cut'].includes(A?.kind) ? Math.sin(A.t * 34) * 0.07 * (1 - A.t / A.len) : 0; m.rotation.z = shake + 0.012 * Math.sin(this.t * 0.9 + i); m.scale.y = 0.86 * (1 + 0.05 * Math.sin((m.userData.pop || 0) * Math.PI)); }
    // Moths, a few to a pot
    { let n = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1.3, 1.3, 1.3); st.pots.forEach((p, i) => { if (!p.crop || !(p.bug > 0.02)) return; const at = SPOTS.pots[i]; for (let k = 0; k < Math.ceil(p.bug * 6) && n < 36; k++) { const a = this.t * (0.9 + k * 0.13) + k * 2.1 + i, r = 0.14 + 0.07 * Math.sin(this.t * 1.7 + k), P = V(at.x + Math.cos(a) * r, at.y + 0.62 + 0.18 * Math.sin(this.t * 1.3 + k * 1.9), at.z + 0.12 + Math.sin(a) * r), f = 0.75 * Math.sin(this.t * 38 + k); this.wings.forEach((w, s) => { q.setFromEuler(e.set(0.3, -a, (s ? -1 : 1) * (0.25 + f), 'YXZ')); w.setMatrixAt(n, M.compose(P, q, one)); }); n++; } }); for (const w of this.wings) { w.count = n; w.visible = n > 0; w.instanceMatrix.needsUpdate = true; } }
    // The stock, laid out along the back of the long table
    for (const [k, z, dz, per] of [['nightjar', -1.95, 0.1, 9], ['nightroll', 0.12, 0.026, 12], ['porch', 0.75, 0.085, 5], ['hush', 2.2, 0.052, 9]]) { let m = this.stacks[k]; if (!m) { m = this.stacks[k] = new THREE.InstancedMesh(itemGeometry(k), this.mat, 36); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.userData.n = -1; this.live.add(m); } const n = Math.min(36, st.goods[k].n); if (n === m.userData.n) continue; m.userData.n = m.count = n; m.visible = n > 0; const o = new THREE.Object3D(), y0 = { nightjar: 0.037, nightroll: 0.009, porch: 0.026, hush: 0.006 }[k]; for (let i = 0; i < n; i++) { const c = i % per, r = Math.floor(i / per), lie = k === 'nightroll'; o.position.set(DEN.x + 4.28 - (lie ? 0 : r * (k === 'nightjar' ? 0.055 : 0.05)), DEN.y + 0.93 + y0 + (lie ? r * 0.014 : 0), z + c * dz + (lie && r % 2 ? 0.013 : 0)); o.rotation.set(0, lie ? Math.PI / 2 : -Math.PI / 2 + 0.25 * Math.sin(i * 3.1), 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; }
  }
  rolled(q) { const st = this.st, a = st.goods.nightjar; a.n--; const Q = Math.min(1, a.q * 0.5 + q * 0.5); st.goods.nightroll = mixIn(st.goods.nightroll, 3, Q); st.count.rolled += 3; this.save(); return { n: 3, q: Q }; }
  sleep() { const g = this.g, night = g.env.hour >= 18 || g.env.hour < 6; g.fade(() => { const to = night ? 8 : 20; g.env.hour = to; for (const p of this.st.pots) { grow(p, 75, this.st.up); if (p.crop) p.w = Math.max(p.w, 0.05); } for (const id in this.st.people) this.st.people[id].wait = Math.max(0, this.st.people[id].wait - 90); for (const c of CREW) this.shift(c, 160); this.st.heat = 0; g.sb.hp = 100; this.save(); g.emit('caption', night ? 'You sleep until the birds are bored of it.' : 'You sleep through the loud part of the day.', 3600); }); }
  trimmed(q) { const st = this.st, n = st.raw.n, Q = Math.min(1, st.raw.q * 0.6 + q * 0.4); st.raw = { n: 0, q: 0 }; st.goods.nightjar = mixIn(st.goods.nightjar, n, Q); st.count.made += n; this.save(); return { n, q: Q }; }
  pressed(q) { const st = this.st, a = st.goods.nightjar; st.sugar--; a.n -= 2; const Q = Math.min(1, a.q * 0.45 + q * 0.55); st.goods.hush = mixIn(st.goods.hush, 8, Q); st.count.hush += 8; this.save(); return { n: 8, q: Q }; }

  // ── Selling
  get wares() { return ['nightjar', this.st.flags.rolls && 'nightroll', this.st.flags.porch && 'porch', this.st.up.press && 'hush'].filter(Boolean); }
  spot(id) { const P = PEOPLE.find((p) => p.id === id); return (this.spots ||= {})[id] ||= this.front(...P.at); }
  known(id) { return this.st.people[id].known; }
  meetAll(...ids) { for (const id of ids) { this.st.people[id].known = true; this.st.people[id].rel = Math.max(10, this.st.people[id].rel); } }
  /** Story orders wait for you. The rest find somebody else after a few minutes. */
  order(id, what, n = 1, quiet, hold = false) { const q = this.st.people[id], P = PEOPLE.find((p) => p.id === id); q.want = { id: what, n, mood: +Math.random().toFixed(2), no: 0, t: 0, hold }; if (!quiet) this.g.emit('toast', `${P.name} wants ${n} ${PRODUCTS[what].name}. ${this.g.nameAt(this.spot(id).x, this.spot(id).z)}`, 4600, { kind: 'said', head: `${P.name} wants ${n} ${PRODUCTS[what].name}`, sub: this.g.nameAt(this.spot(id).x, this.spot(id).z) }); }
  /** Everybody with a craving, and the people who sell for you, for the map. */
  pins() { const out = [], st = this.st; if (!this.on) return out; for (const P of PEOPLE) { const q = st.people[P.id]; if (q.known && q.want) out.push({ ...this.spot(P.id), color: PRODUCTS[q.want.id].color, name: P.name, want: q.want }); else if (!q.known && st.flags.names && !P.free) out.push({ ...this.spot(P.id), color: '#ffffff', name: 'Somebody new', faint: true }); } CREW.forEach((c) => { if (st.crew[c.id].on) { const k = this.g.sb.gangs.crews[c.gang]; out.push({ x: k.x, z: k.z, color: this.raid?.c === c ? '#ff4d55' : '#2fd3c2', name: c.name, crew: c.id }); } }); const D = this.g.den.door; for (const id in this.st.drift) if (this.street.spots?.[id] && this.st.count.street) out.push({ ...this.street.spots[id], color: '#a89a80', name: DRIFTERS.find((p) => p.id === id).name, small: true }); out.push({ x: D.x, z: D.z, color: '#4fd0a0', name: 'The back room', den: true }); return out; }
  deal(P, person) { const q = this.st.people[P.id], w = q.want, lot = this.st.goods[w.id]; if (lot.n < w.n) { this.g.emit('caption', `${P.hi.length < 70 ? P.hi : '“Well?”'} You’re ${w.n - lot.n} short.`, 2800); return; } this.face = person; const fair = worth(w.id, lot.q, q.rel, P.likes === w.id); this.dealing = { P, q, want: w, fair, price: Math.round(fair), line: P.hi, person }; this.g.setMode('talk'); this.g.emit('tale'); }
  /** Name a price. Resolves to how they took it. */
  ask(price) {
    const D = this.dealing, g = this.g, st = this.st, r = verdict(price, D.fair, D.want.mood); D.q.rel = Math.min(100, Math.max(0, D.q.rel + r.rel)); if (!r.ok) { D.want.no++; D.line = any(NO); D.said = r.say; if (D.want.no > 2) { D.q.want = null; D.q.wait = 150; this.leave(); g.emit('caption', any(BYE), 3000); } g.audio.click(0); g.emit('tale'); return false; }
    const n = D.want.n, lot = st.goods[D.want.id], good = lot.q; lot.n -= n; D.q.rel = Math.min(100, D.q.rel + Math.round((good - 0.4) * 12)); D.q.want = null; D.q.wait = 55 + Math.random() * 80; st.rep += n * (0.5 + good * 0.6); st.count.sold += n; if (D.want.id === 'porch') st.count.porch += n; const sum = price * n; st.count.earned += sum; D.person.give = 1; D.person.acting = 2.6; g.sb.guns.gesture = { kind: 'take', t: 0 }; this.pay(sum, `${n} ${PRODUCTS[D.want.id].name} to ${D.P.name}`); this.warm(n); this.leave(); g.emit('caption', good > 0.85 ? '“Where have you been hiding this?”' : good < 0.4 ? '“It’ll have to do.”' : any(YES), 2600); this.save(); return true;
  }
  leave() { this.dealing = this.page = this.hand = this.rough = null; this.close(); this.g.emit('tale'); }
  /** Too much business in one place gets noticed. So does business in front of a policeman. */
  warm(n) { const g = this.g, st = this.st, f = g.focus; if (this.quiet || !g.settings.sandbox.police) return; const seen = g.sb.combat.list.some((p) => p.mind.team === 'police' && p.hp > 0 && Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < 26); st.heat += n * 0.05 * (U.uNight.value > 0.4 ? 0.5 : 1) * (st.flags.dell ? 0.6 : 1); if (seen || st.heat > 1) { st.heat = 0.2; g.sb.police.raise(1.2, 1); g.emit('toast', seen ? 'The police saw that' : 'Somebody called the police about you'); } }
  taste(P, person) { const g = this.g, st = this.st, k = this.wares.includes(P.likes) ? P.likes : 'nightjar', lot = st.goods[k]; if (!lot.n) { g.emit('caption', `You’d need a spare ${PRODUCTS[k].name} to hand over.`, 2600); return; } lot.n--; const q = st.people[P.id]; q.known = true; q.rel = Math.round(8 + lot.q * 26); q.wait = 18; st.rep += 2; person.give = 1; person.acting = 2.6; g.sb.guns.gesture = { kind: 'take', t: 0 }; g.audio.chime(); g.emit('toast', `${P.name}. ${P.about}`, 4600); g.emit('caption', P.hi, 3400); this.save(); }

  // ── People who sell for you
  /** What one of them got through in dt seconds. */
  shift(c, dt) { const q = this.st.crew[c.id]; if (!q.on) return; q.t += dt; while (q.t > c.pace) { q.t -= c.pace; const k = Object.keys(q.stock).filter((id) => q.stock[id].n > 0).sort((a, b) => q.stock[b].n - q.stock[a].n)[0]; if (!k) { q.t = 0; return; } const l = q.stock[k]; l.n--; q.till += Math.round(worth(k, l.q) * (1 - c.cut)); this.st.count.sold++; this.st.rep += 0.4; if (!l.n && !Object.values(q.stock).some((s) => s.n)) this.g.emit('toast', `${c.name} has sold out. There’s $${q.till} to collect`); } }
  hire(id) { const c = CREW.find((q) => q.id === id), k = this.g.sb.gangs.crews[c.gang]; this.st.crew[id].on = true; this.g.sb.gangs.clear(k); k.keep = false; k.rest = 1e9; }
  give(c, k, n) { const a = this.st.goods[k], b = this.st.crew[c.id].stock, m = Math.min(n, a.n); if (m <= 0) return; b[k] = mixIn(b[k], m, a.q); a.n -= m; this.st.flags['fed_' + c.id] = true; this.g.audio.click(1); this.g.emit('tale'); this.save(); }
  collect(c) { const q = this.st.crew[c.id]; if (!q.till) return; const n = q.till; q.till = 0; this.st.count.taken += n; this.st.count.earned += n; this.st.money += n; this.g.audio.chime(); this.g.emit('toast', `+$${n} from ${c.name}`); this.g.emit('tale'); this.save(); }
  buy(id) { const st = this.st, S = SUPPLY[id]; if (st.money < S.price) return false; if (S.max && (id === 'pot' ? st.pots.length : st.up[id]) >= S.max) return null; st.money -= S.price; if (id === 'seeds') st.seeds += S.n; else if (id === 'sugar') st.sugar += S.n; else if (id === 'feed') st.feed += S.n; else if (id === 'pot') st.pots.push({ crop: null, g: 0, w: 0, care: 0 }); else st.up[id] = 1; this.g.audio.chime(); this.g.emit('tale'); this.save(); return true; }
  ledger(tab) { const g = this.g; if (g.mode !== 'play') return; this.page = tab || 'home'; g.audio.hit('steps', 1800, 0.7, 0.16, 0.4); g.setMode('talk'); g.emit('tale'); }

  // ── What the use key does here
  prompt(p) {
    if (this.act) return null; { const u = this.within(p); if (u) return u; } const g = this.g, st = this.st, by = (q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r;
    if (g.home.at === 'den') {
      const T = this.trim.prompt(p) || this.roller.prompt(p) || this.press.prompt(p); if (T) return T; if (p.z < -1.5) { const i = Math.round((p.x - SPOTS.pots[0].x) / 1.12), pot = st.pots[i]; if (pot && Math.abs(p.x - SPOTS.pots[i].x) < 0.62) { if (!pot.crop) return st.flags.cuttings > 0 ? { text: 'Plant the Old Lady’s cutting', go: () => { this.start('seed', i, 1.1); if (this.act) this.act.old = true; } } : st.seeds ? { text: `Plant a seed (${st.seeds} left)`, go: () => this.start('seed', i, 1.1) } : { text: 'Empty pot. No seeds left', go: () => this.ledger('order') }; if (pot.g >= 1) return { text: 'Cut it', go: () => this.start('cut', i, 1.2) }; if (pot.bug > 0.05) return { text: 'Brush the moths off', go: () => this.start('shoo', i, 1.1) }; if (pot.w < 0.72) return { text: pot.w < 0.12 ? 'Water it. It’s dry' : 'Water it', go: () => this.start('water', i, 1.9) }; if (!pot.fed && st.feed) return { text: `Feed it (${st.feed} scoops left)`, go: () => this.start('feed', i, 1.1) }; if (!pot.pinch && pot.g > PINCH[0] && pot.g < PINCH[1]) return { text: 'Pinch out the small shoots', go: () => this.start('pinch', i, 1.2) }; return { text: `${Math.floor(pot.g * 100)}% grown. Leave it be`, go: () => {} }; } }
      if (by(SPOTS.desk, 1.5)) return { text: 'Open the laptop', go: () => this.ledger() }; if (by(SPOTS.cot, 1.25)) return this.quiet ? null : { text: g.env.hour >= 18 || g.env.hour < 6 ? 'Sleep until morning' : 'Sleep until evening', go: () => this.sleep() }; if (by(SPOTS.out, 1.25)) return { text: 'Go outside', go: () => { if (this.locked) { g.emit('toast', this.locked); return; } g.audio.door(); g.fade(() => this.put(false)); } }; return null;
    }
    if (g.home.at) return null; if (by(g.den.door, 1.7)) return { text: 'Go into the back room', go: () => { g.audio.door(); g.fade(() => this.put(true)); } };
    for (const id in this.stood) { const s = this.stood[id]; if (!by(s.pos, 2.3) || s.hp <= 0) continue; if (s.crew) { const q = st.crew[id]; return { text: q.till ? `Collect from ${s.crew.name}, $${q.till}` : `Talk to ${s.crew.name}`, go: () => { this.collect(s.crew); this.face = s; this.hand = s.crew; g.setMode('talk'); g.emit('tale'); } }; } const P = s.buyer, q = st.people[id]; if (!q.known) return { text: `Offer ${P.name.replace(/^The /, 'one of the ')} a taste`, go: () => this.taste(P, s) }; if (q.want) return { text: `Sell ${q.want.n} ${PRODUCTS[q.want.id].name} to ${P.name}`, go: () => this.deal(P, s) }; return { text: `Talk to ${P.name}`, go: () => { g.emit('caption', q.rel > 60 ? '“Not yet. But stay close.”' : '“Later, maybe.”', 2200); } }; }
    { const w = this.street.prompt(p); if (w) return w; }
    if (st.flags.porch) for (const b of this.beds) if (b.m.visible && by(b, 1.7)) return { text: 'Pick the porchlights', go: () => this.pick(b) }; return null;
  }
  pick(b) { const g = this.g, q = 0.5 + Math.random() * 0.45; b.back = this.t + 260; b.m.visible = false; this.st.goods.porch = mixIn(this.st.goods.porch, 2, q); this.st.count.picked = (this.st.count.picked || 0) + 1; g.sb.guns.gesture = { kind: 'take', t: 0 }; g.sb.sparkle(V(b.x, b.m.position.y + 0.15, b.z), 10); g.audio.hit('steps', 1500, 1, 0.08, 0.6); g.emit('toast', `Two porchlights. You have ${this.st.goods.porch.n}`); this.save(); }

  update(dt) {
    super.update(dt); if (!this.on || dt <= 0) return; const g = this.g, st = this.st, f = g.focus, night = U.uNight.value; for (const p of st.pots) grow(p, dt, st.up); this.pests(dt); this.working(dt); this.street.update(dt); this.sync(); if (g.home.at === 'den') this.look(); st.heat = Math.max(0, st.heat - dt * 0.004);
    for (const b of this.beds) b.m.visible = !!st.flags.porch && !g.forest.on && this.t > b.back && (night > 0.3 || this.lit) && Math.hypot(b.x - f.x, b.z - f.z) < 90;
    // Nobody is ever stuck: a drawer always has two seeds in it
    if (st.money < 15 && !st.seeds && !st.raw.n && !st.pots.some((p) => p.crop) && !Object.values(st.goods).some((l) => l.n) && !Object.values(st.crew).some((c) => c.till || Object.values(c.stock).some((l) => l.n))) { st.seeds = 2; g.emit('toast', 'Two seeds, stuck to the bottom of a drawer'); }
    // Buyers
    for (const P of PEOPLE) { const q = st.people[P.id], s = this.spot(P.id), d = Math.hypot(s.x - f.x, s.z - f.z), here = this.stood[P.id], due = !g.home.at && (q.known ? !!q.want || here?.acting > 0 : !!st.flags.names && !P.free); if (q.want && !q.want.hold && !(this.dealing?.P === P) && (q.want.t += dt) > 270) { q.want = null; q.wait = 30; } if (q.known && !q.want && st.flags.trade) { q.wait -= dt; if (q.wait <= 0 && !this.quiet) { const o = this.wares, k = o.includes(P.likes) && Math.random() < 0.7 ? P.likes : any(o); this.order(P.id, k, 1 + Math.floor(Math.random() * (1.4 + q.rel / 24))); } } if (due && d < 90 && !here) { const p = this.person(P.kind, s.x, s.z, s.yaw, { style: 1 + (P.id.length % 3) }); p.buyer = P; p.gear = [['glasses'], ['cap'], [], ['pack'], ['chain'], ['shopping']][P.name.length % 6].filter((k) => k !== 'cap' || P.kind[0] === 'm'); this.stood[P.id] = p; } else if (here && (d > 120 || (!due && d > 26))) this.unstand(P.id); }
    // Your own people
    for (const c of CREW) { const q = st.crew[c.id], k = g.sb.gangs.crews[c.gang], here = this.stood[c.id], hit = this.raid?.c === c; if (q.on && !hit) { k.rest = 1e9; if (k.men.length && !k.keep) g.sb.gangs.clear(k); this.shift(c, dt); } const d = Math.hypot(k.x - f.x, k.z - f.z); if (q.on && !hit && !g.home.at && d < 90 && !here) { const p = this.person(c.kind, k.x, k.z, 0, { dye: new THREE.Color('#3f6a5a') }); p.crew = c; p.gear = c.id === 'bus' ? ['cap'] : c.id === 'coat' ? ['chain'] : []; this.stood[c.id] = p; } else if (here && (d > 120 || hit)) this.unstand(c.id); if (here && !hit) { here.idleT = (here.idleT || 0) + dt; here.count = q.till && here.idleT % 9 < 2.4 && Math.hypot(here.pos.x - f.x, here.pos.z - f.z) > 3 ? Math.min(1, (here.count || 0) + dt * 3) : Math.max(0, (here.count || 0) - dt * 3); } }
    for (const id in this.stood) { const p = this.stood[id]; if (p.acting > 0) { p.acting -= dt; p.give = p.acting > 1.6 ? Math.min(1, (2.6 - p.acting) * 4) : Math.max(0, p.give - dt * 4); if (p.buyer) p.wave = p.acting < 1.3 ? Math.min(1, p.acting * 3) : 0; } else p.give = 0; }
    this.trouble(dt);
  }
  /** Moths find a growing plant every so often. Left alone they eat the care you put in. */
  pests(dt) { const st = this.st; for (const p of st.pots) if (p.bug > 0.02) p.bug = Math.min(1, p.bug + dt / 60); if (this.quiet || !st.flags.supply) return; this.mothT = (this.mothT ?? 90) - dt; if (this.mothT > 0) return; this.mothT = 110 + Math.random() * 130; const p = any(st.pots.filter((q) => q.crop && q.g > 0.15 && q.g < 0.95 && !(q.bug > 0))); if (!p) return; p.bug = 0.3; this.g.emit('toast', 'Moths have found one of the plants', 4200, { kind: 'said', head: 'Moths on the plants', sub: 'Brush them off before they eat the leaf' }); }
  /** Whoever came to the back room has gone. */
  unvisit() { for (const p of [...this.folk]) if (!p.buyer && !p.crew) this.folk.splice(this.folk.indexOf(p), 1); this.face = null; }
  unstand(id) { const p = this.stood[id]; delete this.stood[id]; const i = this.folk.indexOf(p); if (i >= 0) this.folk.splice(i, 1); }
  /** Now and then somebody wants their corner back. */
  trouble(dt) {
    const g = this.g, st = this.st, R = this.raid; if (R) { const k = R.k; R.left -= dt; const d = Math.hypot(k.x - g.focus.x, k.z - g.focus.z); if (d < 130 && !k.men.length && !R.met) { R.met = true; k.rest = 0; g.sb.gangs.corner(k); g.sb.gangs.spawn(k); k.keep = true; } if (R.met && !this.left(k.men)) { this.raid = null; k.keep = false; k.rest = 1e9; st.rep += 6; st.money += 60; g.emit('toast', `+$60 and ${R.c.name} has the corner back`); this.save(); } else if (R.left <= 0 && d > 50) { this.raid = null; g.sb.gangs.clear(k); k.rest = 1e9; const q = st.crew[R.c.id]; q.till = 0; for (const s in q.stock) q.stock[s].n = 0; g.emit('toast', `${R.c.name} was cleaned out. Everything on the corner is gone`); this.save(); } return; }
    if (this.quiet || g.home.at || !st.crew.cricket.on) return; this.evT -= dt; if (this.evT > 0) return; this.evT = 420 + Math.random() * 300; const on = CREW.filter((c) => st.crew[c.id].on); if (!on.length) return; const c = any(on), k = g.sb.gangs.crews[c.gang]; this.raid = { c, k, left: 150 }; g.emit('toast', `${k.d.name} are back on ${c.name}’s corner. Two and a half minutes`, 6000, { kind: 'law', head: `${k.d.name} on ${c.name}’s corner`, sub: 'Get there in two and a half minutes' });
  }
}
export { PRODUCTS, PEOPLE, CREW, rank, DEN, SPOTS, cleanInv, wrap };
