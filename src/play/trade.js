import { Geo, L } from '../core/geo.js';
import * as THREE from 'three';
import { FLOWERS, ITEMS, single } from './items.js';
import { SHOPS, SHOP, SHOP_NAMES } from '../world/stores.js';
import { U } from '../core/materials.js';
import { KERB } from '../world/city.js';

const any = (a) => a[Math.floor(Math.random() * a.length)], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const START_CASH = 60;
/** What each kind of seller keeps, in shelves of [item, dollars, how many you get]. */
const carts = (price, ...ids) => ids.map((id) => ['cart', price, 1, id]);
export const STOCK = {
  corner: [['From the shelves', [['soda', 2], ['energy', 4], ['chips', 3], ['sandwich', 7], ['beer', 4]]], ['Behind the counter', [['cigarette', 9, 10], ['cigar', 8], ['papers', 6], ['vape', 25], ['gummies', 12, 2]]], ['Under the counter', [['study', 20, 2], ['naloxone', 15], ['bat', 20], ['knife', 18]]], ['Yarts', [['yart', 45], ['yartpen', 20], ...carts(25, 'bluedream', 'ogkush', 'lemon', 'sour', 'pineapple', 'cheese')]]],
  liquor: [['Bottles', [['beer', 4], ['wine', 12], ['whiskey', 22], ['energy', 4]]], ['Smokes', [['cigarette', 9, 10], ['cigar', 8], ['blunt', 10], ['pipe', 14], ['yartpen', 20]]], ['Carts', carts(25, 'northern', 'granddaddy', 'widow', 'couch', 'maui', 'gold')], ['Ask quietly', [['nitrous', 6, 3], ['molotov', 15], ['stun', 60], ['sawnoff', 120]]]],
  wok: [['From the wok, boxed to go', [['lomein', 11], ['orange', 13], ['friedrice', 9]]], ['Cold drinks', [['soda', 2], ['beer', 4], ['energy', 4]]]],
};
const ALLEY = [['coke', 30], ['crack', 20], ['meth', 25], ['down', 25], ['fent', 15], ['pcp', 25], ['opium', 30], ['ketamine', 25], ['dmt', 35], ['bars', 12, 2], ['lean', 15], ['study', 18, 2], ['twocb', 15], ['salvia', 14], ['lsd', 12, 2], ['pill', 10, 2]], COAT = [['pistol', 90], ['smg', 220], ['revolver', 160], ['machete', 35], ['grenade', 40, 2], ['naloxone', 10]];
const NAMES = ['Half-Moon', 'Teeth', 'Uncle Static', 'Slim', 'The Dentist', 'Quarters', 'Mothman', 'Lefty', 'Cousin Ray', 'Nine Lives', 'Wet Paul', 'Sundial'], HAIL = ['“You looking, or you lost?”', '“Keep your voice down.”', '“I got what the wizards won’t touch.”', '“You police? You have to say if you’re police.”', '“Nobody gets this stuff. Nobody.”', '“Cash. I don’t do favors.”'];
const WOK = ['“Five minutes. It’s always five minutes.”', '“Chopsticks are in the bag. Napkins too. Use them.”', '“Eat it hot. It knows when you don’t.”', '“The orange one? Good choice.”'], TILL = ['“Find everything all right?”', '“That machine’s been broken since spring.”', '“We’re out of the other kind.”', '“You need a bag?”', '“Read it, you buy it.”'];

/** Money, the shops you can walk into, the people in the alleys, and small jobs that pay. */
export class Trade {
  constructor(g, stores, city) {
    this.g = g; this.rooms = stores.rooms; this.doors = stores.doors; this.cash = START_CASH; this.open = null; this.job = null; this.kind = null; this.door = null; const P = g.people; P.traders = this.near = []; P.onStand = (p, dt, d) => this.stand(p, dt, d); for (const k in this.rooms) g.scene.add(this.rooms[k]);
    for (const d of this.doors) g.city.interact.push({ x: d.sx, y: KERB, z: d.sz, r: 1.5, label: SHOPS[d.kind].label, go: () => this.enter(d) }); for (const k in SHOPS) { const S = SHOPS[k]; g.city.interact.push({ x: S.x + SHOP.enter[0] - 0.4, y: S.y, z: S.z + SHOP.enter[2], r: 1.1, label: 'Go back outside', go: () => this.leave() }); }
    this.clerks = Object.keys(SHOPS).map((k) => { const S = SHOPS[k], p = P.make({ corner: 'm3', liquor: 'f2', wok: 'm1' }[k]); return Object.assign(p, { trader: true, clerk: k, name: { corner: 'The clerk', liquor: 'The owner', wok: 'The cook' }[k], ...(k === 'wok' ? { dye: new THREE.Color('#f4f1ea') } : {}), home: V(S.x + SHOP.clerk[0], S.y, S.z + SHOP.clerk[2]), face: Math.PI, h: 1, texts: false }); });
    // One dealer to an alley, never two within shouting distance, standing wherever there is room between the bins
    const free = (x, z) => !city.colliders.some((c) => Math.abs(c.x - x) < c.w / 2 + 0.5 && Math.abs(c.z - z) < c.d / 2 + 0.5 && c.y < 1.6 && c.y + c.h > 0.3), at = []; for (const a of [...city.alleys].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) { if (at.length >= NAMES.length || at.some((q) => Math.hypot(q.x - a.x, q.z - a.z) < 105)) continue; let s = null; for (let k = 0; k < 60 && !s; k++) { const along = ((k * 7) % 41) - 20, side = k % 2 ? 1.6 : -1.6, x = a.x + (a.axis === 'z' ? side : along), z = a.z + (a.axis === 'z' ? along : side); if (free(x, z)) s = { x, z, yaw: a.axis === 'z' ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI }; } if (s) at.push(s); }
    this.dealers = at.map((s, i) => { const p = P.make(['g1', 'm7', 'g3', 'g2', 'f4', 'g1', 'm6', 'g3'][i % 8]), n = (l, c) => [...l].sort((a, b) => Math.sin(i * 31 + a[1] * 7 + a[0].length * 13) - Math.sin(i * 31 + b[1] * 7 + b[0].length * 13)).slice(0, c); return Object.assign(p, { trader: true, name: NAMES[i], home: V(s.x, KERB, s.z), face: s.yaw, h: 0.98 + (i % 4) * 0.02, texts: false, dye: new THREE.Color(['#1c1c22', '#2a2230', '#23302a', '#33231f'][i % 4]), stock: [['In his pockets', n(ALLEY, 9)], ['Inside the coat', n(COAT, 3)], ['Carts, no box, no questions', [...Object.keys(FLOWERS)].sort((a, b) => Math.sin(i * 31 + a.charCodeAt(1) * 7 + a.length * 13) - Math.sin(i * 31 + b.charCodeAt(1) * 7 + b.length * 13)).slice(0, 5).map((id) => ['cart', 14, 1, id])]] }); });
    // A barrel fire beside each dealer, so the alley can be told from the street
    { const G = new Geo(); this.fires = this.dealers.map((p) => { const c = Math.cos(p.face), s2 = Math.sin(p.face), x = p.home.x + c * 1.15, z = p.home.z - s2 * 1.15; G.set({ color: '#5a3322', layer: L.metal, metal: 0.5, rough: 0.8 }).tube([x, KERB, z], [x, KERB + 0.86, z], 0.29, 0.29, 16, false); for (const y of [0.02, 0.3, 0.58, 0.86]) G.tube([x, KERB + y - 0.015, z], [x, KERB + y + 0.015, z], 0.305, 0.305, 16, false); G.set({ color: '#ff7a2a', glow: 1.3 }).tube([x, KERB + 0.6, z], [x, KERB + 0.72, z], 0.27, 0.27, 12); return V(x, KERB + 0.86, z); }); const m = new THREE.Mesh(G.build(), city.mats.city); m.castShadow = true; g.scene.add(m); this.barrels = m;
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#ff9a4a'); gr.addColorStop(0.2, '#8a3f16'); gr.addColorStop(0.45, '#2e1206'); gr.addColorStop(0.7, '#0d0502'); gr.addColorStop(1, '#000000'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const look = { map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }, disc = new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2); this.halo = new THREE.SpriteMaterial(look); this.pool = new THREE.MeshBasicMaterial({ ...look, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }); for (const q of this.fires) { const s = new THREE.Sprite(this.halo); s.position.copy(q); s.scale.setScalar(5); m.add(s); const f = new THREE.Mesh(disc, this.pool); f.position.set(q.x, KERB + 0.06, q.z); m.add(f); } }
    for (const p of [...this.clerks, ...this.dealers]) this.back(p);
  }
  // ── Money
  get money() { return this.g.story.on ? this.g.story.money : this.cash; }
  set money(v) { v = Math.max(0, Math.round(v)); if (this.g.story.on) this.g.story.st.money = v; else this.cash = v; }
  /** What a dollar is worth: study pills and some flowers raise it. */
  get rate() { return this.g.sb.body.feel.pay || 1; }
  earn(n, why, quiet) { n = Math.round(n * this.rate); if (n <= 0) return 0; this.money += n; this.g.audio.chime(); if (!quiet) this.g.emit('toast', `+$${n}${why ? ' ' + why : ''}${this.rate > 1 ? `, ×${+this.rate.toFixed(1)} pay` : ''}`); this.g.emit('tale'); return n; }
  spend(n) { if (this.money < n) return false; this.money -= n; this.g.audio.chime(); this.g.emit('tale'); return true; }
  /** Leaving the sandbox for a story: put its money and its place away first, and never carry a job across. */
  part(sandbox) { this.job = null; if (sandbox && !this.g.forest.on) this.g.autosave(); }
  reset(cash = START_CASH) { this.cash = cash; this.job = null; this.close(true); for (const p of [...this.clerks, ...this.dealers]) this.back(p); for (const d of this.doors) d.robbed = 0; }

  // ── Walking in and out
  get inside() { return this.g.home.at in SHOPS; }
  /** Which shop a position is inside, if any. */
  static room(p) { for (const k in SHOPS) { const S = SHOPS[k]; if (Math.abs(p.x - S.x) < 7 && Math.abs(p.y - S.y) < 5 && Math.abs(p.z - S.z) < 6) return k; } return null; }
  enter(d) { const g = this.g; g.audio.door(); g.fade(() => { this.door = d; const S = SHOPS[d.kind], [x, y, z] = SHOP.enter; g.home.stand(); g.phys.stream(S.x, S.z); g.walker.teleport(S.x + x + 0.9, S.y + y + 0.03, S.z + z); g.yaw = -Math.PI / 2; g.pitch = 0; g.eyeY = S.y; const c = this.clerks.find((q) => q.clerk === d.kind); if (d.robbed > g.time || c.hp > 0) this.back(c); g.home.where(); setTimeout(() => g.audio.chime(), 250); }); }
  leave() { const g = this.g, k = g.home.at, d = this.door?.kind === k ? this.door : this.doors.find((q) => q.kind === k); g.audio.door(); g.fade(() => { g.phys.stream(d.sx, d.sz); g.walker.teleport(d.sx, KERB + 0.05, d.sz); g.yaw = d.ry + Math.PI; g.pitch = 0; g.eyeY = KERB; g.home.where(); }); }

  // ── The people who sell
  back(p) { if (p.rag) this.g.sb.rags.stop(p); Object.assign(p, { hp: 100, gone: false, fight: false, panic: 0, freeze: 0, stun: 0, up: 1, fromT: 0, atk: 0, robbed: false, fell: false, inj: null, limp: null, clutch: null, clutchK: 0, reel: null, sway: null, dying: 0, cuts: null, wounds: null, tear: null, bleed: 0, pooled: false, M: null, move: 0, cur: 0 }); p.dodge.set(0, 0, 0); p.pos.copy(p.home); p.yaw = p.face; }
  /** Called for each of them while they are up: stands where they belong and keeps an eye on you. */
  stand(p, dt, d) {
    const f = this.g.focus, k = Math.min(1, dt * 5); p.freeze = Math.max(0, (p.freeze || 0) - dt); p.stun = Math.max(0, (p.stun || 0) - dt); if (p.hp < 100 && !p.clerk && !p.fell && d < 26) { p.fell = true; p.fight = true; p.swing = 0.5; return; } if (p.hp < 100 && p.clerk) p.freeze = Math.max(p.freeze, 4);
    p.dodge.multiplyScalar(Math.exp(-dt * 5)); p.pos.addScaledVector(p.dodge, p.clerk ? 0 : dt); const hx = p.home.x - p.pos.x, hz = p.home.z - p.pos.z, away = Math.hypot(hx, hz), sees = d < 8 && Math.abs(f.y - p.pos.y) < 3; let want = p.face; if (away > 0.4) { want = Math.atan2(-hx, -hz); p.cur = 1.5; p.pos.x += (hx / away) * 1.5 * dt; p.pos.z += (hz / away) * 1.5 * dt; p.phase += 6 * dt; } else { p.cur = 0; if (sees) want = Math.atan2(-(f.x - p.pos.x), -(f.z - p.pos.z)); } p.move += ((away > 0.4 ? 1 : 0) - p.move) * k; const dy = wrap(want - p.yaw); p.yaw += dy * Math.min(1, dt * 4); p.look = sees ? [Math.max(-0.9, Math.min(0.9, dy)), 0.02] : [0.6 * Math.sin(this.g.time * 0.4 + p.seed * 9), 0];
    p.hands = (p.hands || 0) + ((p.freeze > 0 ? 1 : 0) - (p.hands || 0)) * k; p.guard = 0; p.scared = 0; p.talk = (p.talk || 0) + ((this.open?.who === p ? 0.9 : 0) - (p.talk || 0)) * k; p.panic = 0; if (!p.clerk && sees && d < 5 && !(p.said > this.g.time) && !this.g.story.busy) { p.said = this.g.time + 40; p.met = true; this.g.emit('caption', any(HAIL), 2600); }
  }
  /** One of them has been killed: their takings are on the floor. */
  fell(p) { if (p.taken) return; p.taken = true; p.until = this.g.time + 90; if (this.open?.who === p) this.close(); if (p.clerk) { if (this.door) this.door.robbed = this.g.time + 240; this.earn(40 + Math.random() * 60, 'from the till'); } else this.earn(45 + Math.random() * 110, 'from inside the coat'); }
  prompt(pos) {
    const j = this.job; if (j && Math.hypot(pos.x - j.x, pos.z - j.z) < 2.6 && Math.abs(pos.y - KERB) < 2) return { text: 'Hand over the delivery', go: () => this.deliver() };
    for (const p of this.near) { if (p.hp <= 0 || p.rag || p.gone || p.fight) continue; const r = p.clerk ? 2.7 : 2.2; if (Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z) > r || Math.abs(pos.y - p.pos.y) > 1.5) continue; if (p.freeze > 0) return p.robbed ? null : { text: p.clerk ? 'Empty the till' : 'Turn out his pockets', go: () => this.rob(p) }; return { text: p.clerk === 'wok' ? 'Order some food' : p.clerk ? 'Ask for something' : `Buy from ${p.name}`, go: () => this.shop(p) }; } return null;
  }
  rob(p) { const g = this.g; p.robbed = true; p.freeze = 5; p.until = g.time + 200; if (p.clerk && this.door) { if (this.door.robbed > g.time) { g.emit('toast', 'The till is still empty from last time'); return; } this.door.robbed = g.time + 240; } this.earn(p.clerk ? 55 + Math.random() * 95 : 30 + Math.random() * 70, p.clerk ? 'from the till' : 'and he’ll remember your face'); if (!p.clerk) for (const [id, , n] of p.stock[0][1].slice(0, 2)) g.sb.guns.give(id, n || 1); g.sb.guns.gesture = { kind: 'take', t: 0 }; if (p.clerk) g.sb.police.raise(1.2, 1); }
  /** Opens a counter: the screen is drawn from this. */
  shop(p) {
    const g = this.g; p.met = true; if (p.clerk && this.door?.robbed > g.time) { g.emit('caption', '“Out. I remember you. Out!”', 2600); return; } const can = p.clerk && !this.job && (!g.story.on || g.story.st.flags.done) && !g.forest.on;
    this.open = { who: p, title: p.clerk ? SHOP_NAMES[p.clerk] : p.name, line: any(p.clerk === 'wok' ? WOK : p.clerk ? TILL : HAIL), shelves: p.clerk ? STOCK[p.clerk] : p.stock, job: can ? { label: 'Take a delivery', about: 'Carry a bag across town. Pays by distance, more if you’re quick.', go: () => this.take() } : null }; this.face(p); g.setMode('talk'); g.emit('tale');
  }
  face(p) { this.look = p; }
  close(quiet) { if (!this.open) return; this.open = null; this.look = null; if (!quiet) { this.g.emit('tale'); if (this.g.mode === 'talk') this.g.setMode('play'); } if (this.g.story.on) this.g.story.save(); }
  /** Buys one line. True when sold, null when you already own the only one you need, false when you are short. */
  buy([id, price, n = 1, strain]) { const G = this.g.sb.guns, d = ITEMS[id]; if (d.cls !== 'gun' && single(d) && G.inv.have[id]) return null; if (!this.spend(price)) return false; G.give(id, n, strain); return true; }

  // ── Deliveries
  take() { const g = this.g, f = this.door ? { x: this.door.sx, z: this.door.sz } : { x: 0, z: 0 }, far = this.g.city.fronts.filter((q) => { const d = Math.hypot(q.x - f.x, q.z - f.z); return d > 180 && d < 640; }), q = any(far); if (!q) return; const x = q.x + Math.sin(q.ry) * 1.8, z = q.z + Math.cos(q.ry) * 1.8, d = Math.abs(x - f.x) + Math.abs(z - f.z); this.job = { x, z, y: 2.4, pay: Math.round(12 + d * 0.055), left: 40 + d / 7.5, all: 40 + d / 7.5, what: any(['a warm paper bag', 'a box that hums', 'three sandwiches and a note', 'a crate of something fizzy', 'a birthday cake', 'one very heavy envelope']) }; this.close(); g.setWaypoint({ x, z }); g.emit('toast', `You take ${this.job.what}. Follow the route to the door.`, 4200); }
  deliver() { const j = this.job, quick = Math.max(0, j.left / j.all); this.job = null; this.g.sb.guns.gesture = { kind: 'take', t: 0 }; if (this.g.waypoint && Math.hypot(this.g.waypoint.x - j.x, this.g.waypoint.z - j.z) < 3) this.g.setWaypoint(null); this.earn(j.pay * (1 + quick * 0.8), quick > 0 ? 'for the delivery, tip included' : 'for the delivery, late'); }

  update(dt) {
    const g = this.g, f = g.focus; for (const k in this.rooms) this.rooms[k].visible = g.home.at === k; this.near.length = 0; if (!g.forest.on) for (const p of [...this.clerks, ...this.dealers]) { const d = Math.hypot(f.x - p.pos.x, f.z - p.pos.z); if (p.until && g.time > p.until && d > 60) { p.until = 0; p.taken = false; this.back(p); } if (p.rag && d > 130) this.back(p); if (d < 110) { if (!this.was?.has(p) && !p.rag && p.hp > 0 && p.hp < 100) this.back(p); this.near.push(p); } } this.was = new Set(this.near); if (g.home.at === 'wok' && dt > 0 && Math.random() < dt * 14) { const S = SHOPS.wok, r = Math.random; g.parts.puff(S.x + 0.75 + Math.floor(r() * 4) * 1.1 + (r() - 0.5) * 0.2, S.y + 1.1, S.z - 3.05, 0, 0.5 + r() * 0.3, 0, 0.09, 0.16, 1.3, 0, 0, 2.4); } this.barrels.visible = g.city.group.visible; this.halo.opacity = this.pool.opacity = (0.12 + 0.5 * U.uNight.value) * (0.88 + 0.12 * Math.sin(g.time * 11) * Math.sin(g.time * 7.3)); if (this.barrels.visible && dt > 0) for (const q of this.fires) if (Math.hypot(q.x - f.x, q.z - f.z) < 45) { const r = Math.random; if (r() < dt * 46) g.parts.puff(q.x + (r() - 0.5) * 0.3, q.y - 0.1, q.z + (r() - 0.5) * 0.3, 0, 0.9 + r() * 0.7, 0, 0.17, 0.75, 0.4 + r() * 0.3, 1, 0, 0.6); if (r() < dt * 2) g.parts.puff(q.x, q.y + 0.5, q.z, (r() - 0.5) * 0.5, 1.5, (r() - 0.5) * 0.5, 0.012, 0.9, 1.2, 1, 0, 0); }
    if (this.job && dt > 0) this.job.left -= dt; const p = this.look; if (g.mode === 'talk' && this.open && p) { const C = g.camera.position, dx = p.pos.x - C.x, dz = p.pos.z - C.z, k = 1 - Math.exp(-dt * 5); g.yaw += wrap(Math.atan2(-dx, -dz) - g.yaw) * k; g.pitch += (Math.atan2(p.pos.y + 1.5 * p.h - C.y, Math.hypot(dx, dz)) * 0.9 - g.pitch) * k; }
  }
}
