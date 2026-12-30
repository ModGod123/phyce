const any = (a) => a[Math.floor(Math.random() * a.length)];
const SAY = {
  hands: ['“Okay, okay! Easy.”', '“Please don’t. Take whatever you want.”', '“I’ve got kids, man.”', '“Hands are up! They’re up!”', '“Just… point it somewhere else.”'], run: ['“He’s got a gun!”', '“Nope. No. Nope.”', '“Somebody help!”'], fight: ['“You won’t do it.”', '“Wrong person, pal.”', '“Give me that!”'], grab: ['They knock it out of your hands.'],
  hello: ['“Hey.”', '“Do I know you?”', '“Nice day for it. Whatever it is.”', '“You look like you’ve seen a wizard.”', '“Bus is late again.”', '“I’m walking here.”', '“Mind the potholes on the Flats.”', '“They say the lamps hum if you listen.”', '“Love the jacket.”'], busy: ['“Not now.”', '“I’m late.”', '“Sorry, no change.”'], again: ['“You already said hello.”', '“Are you all right?”', '“This is getting strange.”'], scared: ['“Stay away from me!”', '“I didn’t see anything!”'], drive: ['“Take it! Take the car!”'], bump: ['“Hey!”', '“Watch it.”', '“Excuse you.”', '“Eyes up, friend.”'],
};
const LOOT = [['cigarette', 1, 6], ['pill', 1, 2], ['joint', 1, 2], ['vape', 1, 1], ['wheezepink', 1, 1], ['wheezemango', 1, 1], ['pufferpink', 1, 1], ['puffergrape', 1, 1], ['brownie', 1, 1], ['lsd', 1, 1]];

/** What ordinary people do when a gun is pointed at them, and when you simply walk up and talk. */
export class Nerve {
  constructor(g, sb) { this.g = g; this.sb = sb; this.t = 0; }
  say(k, ms = 2300) { if (!this.g.story.on || !this.g.story.busy) this.g.emit('caption', any(SAY[k]), ms); }
  /** Is a weapon raised at somebody right now? */
  get raised() { const G = this.sb.guns, d = G.def; return d.cls === 'gun' && G.draw > 0.7 && !this.sb.tumble.on && !(G.reloadT > 0 && G.aim < 0.2); }
  /** Whoever is standing closest to the line of fire, if nothing is in the way. */
  target() {
    const g = this.g, { o, d } = this.sb.guns.ray(), eye = this.sb.guns.eye(), aim = this.sb.guns.aim; let best = null, bs = Math.cos(aim > 0.4 ? 0.075 : 0.13); const list = g.people.active || [];
    for (const p of list) { if (p.mind || p.gone || p.rag || p.hp <= 0 || p.inj?.crawl) continue; const x = p.pos.x - o.x, z = p.pos.z - o.z, flat = Math.hypot(x, z), y = Math.max(p.pos.y + 0.3, Math.min(p.pos.y + 1.75, o.y + (d.y / (Math.hypot(d.x, d.z) || 1e-3)) * flat)) - o.y, l = Math.hypot(x, y, z); if (l > (aim > 0.4 ? 26 : 11)) continue; const c = (x * d.x + y * d.y + z * d.z) / l; if (c > bs) { bs = c; best = p; } }
    if (best && !this.sb.combat.clearLine(eye, { x: best.pos.x, y: best.pos.y + 1.3, z: best.pos.z })) return null; return best;
  }
  update(dt) {
    const g = this.g; if (!g.playing || (g.home.at && !g.trade.inside) || g.forest.on) return; this.t -= dt; if (this.t > 0) return; const step = 0.1 - Math.min(0, this.t); this.t = 0.1; const f = g.focus, near = g.people.active || [];
    if (!g.car && this.bumpT !== undefined) this.bumpT -= step; else this.bumpT = 0; if (!g.car && this.bumpT <= 0) for (const p of near) if (!p.mind && !p.rag && !p.gone && p.hp > 0 && !(p.panic > 0) && Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < 0.62 && (g.walker.speed || 0) > 2.4) { this.bumpT = 5; p.stun = 0.35; this.sb.recoil(p, 0.45); this.say('bump', 1500); break; }
    if (!this.raised) { this.held = 0; return; } const p = this.target(); if (!p) { this.held = 0; const c = this.driver(); if (c) this.stick(c); return; }
    if (p !== this.at) { this.at = p; this.held = 0; } this.held += step; if (p.freeze > 0) { p.freeze = Math.max(p.freeze, 1.8); return; } if (this.held < (p.alert ? 0.22 : 0.45) || p.nerve > g.time) return; p.nerve = g.time + 14; this.decide(p);
  }
  decide(p) {
    const g = this.g, r = p.clerk ? 1 : Math.random(), brave = p.clerk ? 0 : p.trader ? 0.45 : this.sb.cfg.brave; if (p.clerk || (p.trader && r >= brave)) { p.freeze = 6; this.say('hands'); this.sb.police.crime('assault', p.pos); return; } p.texts = false; if (p.panic > 0 && !(r < brave)) return; const near = Math.hypot(p.pos.x - g.focus.x, p.pos.z - g.focus.z);
    if (r < brave || this.sb.dev.riot) { p.fight = true; p.swing = 0.6; p.grab = Math.random() < 0.5; p.freeze = 0; this.say('fight'); } else if (r < brave + (1 - brave) * (near < 9 ? 0.62 : 0.3)) { p.freeze = 2.6 + Math.random() * 2; p.panic = 0; this.say('hands'); } else { p.panic = 13 + Math.random() * 6; p.turned = false; this.say('run'); }
    this.sb.police.crime('assault', p.pos); for (const o of g.people.active) if (o !== p && !o.mind && !o.rag && !o.fight && !(o.panic > 0) && !(o.freeze > 0) && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 13) { if (Math.random() < 0.55) o.panic = 7 + Math.random() * 6; else { o.stun = Math.max(o.stun || 0, 1 + Math.random()); o.nerve = g.time + 3; } }
  }
  driver() { const g = this.g; if (g.car) return null; const { o, d } = this.sb.guns.ray(); let best = null, bs = 0.985; for (const c of g.fleet.cars) { if (c.mode !== 'traffic' || !(c.crew?.[0]?.hp > 0) || c.crew[0].cop || c.gave) continue; const x = c.pos.x - o.x, y = c.pos.y + c.spec.belt - o.y, z = c.pos.z - o.z, l = Math.hypot(x, y, z); if (l > 13) continue; const k = (x * d.x + y * d.y + z * d.z) / l; if (k > bs) { bs = k; best = c; } } return best; }
  /** A driver at gunpoint either floors it or gives up the car. */
  stick(c) { c.gave = true; if (Math.abs(c.speed) < 5 && Math.random() < 0.6 && !c.spec.bus) { this.say('drive'); const g = this.g, crew = c.crew; g.bodies.drop(c); c.mode = 'parked'; c.stray = true; c.speed = 0; this.sb.evict(c, -1, true); for (const p of crew) { p.freeze = 1.6; p.panic = 14; } g.audio.door(); this.sb.police.crime('carjack', c.pos); } else { c.cruise = 24; c.scared = true; this.g.audio.horn?.(c.pos); } }
  /** The person you could speak to: right in front of you and not running. */
  near(pos) { const g = this.g, s = Math.sin(g.yaw), c = Math.cos(g.yaw); let best = null, bd = 2.1; for (const p of g.people.active || []) { if (p.mind || p.trader || p.gone || p.rag || p.hp <= 0 || p.fight || p.panic > 0) continue; const x = p.pos.x - pos.x, z = p.pos.z - pos.z, d = Math.hypot(x, z); if (d < bd && Math.abs(p.pos.y - pos.y) < 1 && (-x * s - z * c) / (d || 1) > 0.6) { bd = d; best = p; } } return best; }
  prompt(pos) { const p = this.near(pos); if (!p) return null; if (p.freeze > 0 && !p.robbed) return { text: 'Take what they have', go: () => this.rob(p) }; return { text: 'Talk', go: () => this.talk(p) }; }
  talk(p) { const g = this.g; p.chat = (p.chat || 0) + 1; p.stun = 2.2; p.yaw = Math.atan2(-(g.focus.x - p.pos.x), -(g.focus.z - p.pos.z)); p.talkT = 2; this.say(p.robbed || p.freeze > 0 ? 'scared' : p.chat > 2 ? 'again' : Math.random() < 0.25 ? 'busy' : 'hello'); if (p.chat > 4) { p.panic = 6; p.stun = 0; } }
  rob(p) { p.robbed = true; p.freeze = Math.max(p.freeze, 2.4); const n = Math.random() < 0.3 ? 2 : 1, got = [...LOOT].sort(() => Math.random() - 0.5).slice(0, n); for (const [id, a, b] of got) this.sb.guns.give(id, a + Math.floor(Math.random() * (b - a + 1))); this.sb.guns.gesture = { kind: 'take', t: 0 }; this.g.trade.earn(5 + Math.floor(Math.random() * 30), 'and whatever they were carrying'); this.sb.police.crime('assault', p.pos); }
}
