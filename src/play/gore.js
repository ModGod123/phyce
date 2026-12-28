import * as THREE from 'three';
import { Geo } from '../core/geo.js';
import { looseMaterial, patch } from '../core/materials.js';
import { rot } from './damage.js';
import { NB, PLAIN } from '../world/anim.js';

/** Everything a player can change about blood. Amounts are multipliers; `last` is in seconds. */
export const goreDefaults = () => ({ on: true, blood: 1, spray: 1, size: 1, limbs: true, ease: 0.5, chunks: true, wounds: true, pools: true, walls: true, lens: true, last: 90, style: 'real', color: '#420303' });
export const GORE_RANGES = { blood: [0.1, 3], spray: [0.3, 3], size: [0.4, 2.5], ease: [0, 1], last: [10, 300] };
export const GORE_PRESETS = {
  None: { on: false }, Light: { blood: 0.4, spray: 0.7, size: 0.7, limbs: false, chunks: false, pools: false, lens: false }, Realistic: {}, Brutal: { blood: 1.9, spray: 1.5, size: 1.4, ease: 0.8, last: 200 }, Ridiculous: { blood: 3, spray: 3, size: 2.2, ease: 1, last: 300 }, Paint: { blood: 1.8, spray: 1.7, size: 1.6, style: 'paint' },
};
// Where a body can come apart: the ragdoll joint to undo, the bones that leave, the bone they hung from, the ragdoll body that takes the kick, and how much it stands.
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const PARTS = {
  head: { joint: 0, bones: [4], from: 3, body: 9, hold: 110, r: 0.06 },
  armL: { joint: 6, bones: span(6, 10), from: 5, body: 5, hold: 85, r: 0.062 }, foreL: { joint: 8, bones: span(7, 10), from: 6, body: 6, hold: 62, r: 0.043 }, legL: { joint: 2, bones: span(11, 13), from: 0, body: 1, hold: 135, r: 0.085 }, shinL: { joint: 4, bones: span(12, 13), from: 11, body: 2, hold: 95, r: 0.056 },
  armR: { joint: 7, bones: span(15, 19), from: 14, body: 7, hold: 85, r: 0.062 }, foreR: { joint: 9, bones: span(16, 19), from: 15, body: 8, hold: 62, r: 0.043 }, legR: { joint: 3, bones: span(20, 22), from: 0, body: 3, hold: 135, r: 0.085 }, shinR: { joint: 5, bones: span(21, 22), from: 20, body: 4, hold: 95, r: 0.056 },
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a) => (Math.random() - 0.5) * a, inside = (a, b) => a !== b && PARTS[a].bones.every((x) => PARTS[b].bones.includes(x));
const joint = (p, bone, j) => { const J = (p.rig || PLAIN).J[j], M = p.M, o = bone * 12; return [0, 1, 2].map((r) => M[o + r * 4] * J[0] + M[o + r * 4 + 1] * J[1] + M[o + r * 4 + 2] * J[2] + M[o + r * 4 + 3]); };
const shut = (M, bones, at) => { for (const b of bones) { M.fill(0, b * 12, b * 12 + 12); for (let r = 0; r < 3; r++) M[b * 12 + r * 4 + 3] = at[r]; } };
/** The body without what it has lost: missing bones shrink to the joint, which closes the skin over it. */
export function remains(p) { const M = (p.whole ||= new Float32Array(NB * 12)); M.set(p.M); for (const c of [...p.cuts].sort((a, b) => PARTS[a.part].bones.length - PARTS[b.part].bones.length)) shut(M, PARTS[c.part].bones, joint(p, PARTS[c.part].from, PARTS[c.part].bones[0])); return M; }
/** One lost piece: the same person with every other bone shrunk away. */
export function piece(p, c) { const P = PARTS[c.part], root = P.bones[0], M = (c.M ||= new Float32Array(NB * 12)); M.set(p.M); shut(M, span(0, NB - 1).filter((b) => !P.bones.includes(b)), joint(p, root, root)); for (const n of p.cuts) if (inside(n.part, c.part)) shut(M, PARTS[n.part].bones, joint(p, PARTS[n.part].from, PARTS[n.part].bones[0])); return M; }

const DROPS = 420, SPLATS = 520, LUMPS = 130, STUMPS = 72;
/** Blood, wounds, severed limbs and what is left on the walls. */
export class Gore {
  constructor(g, sb) {
    this.g = g; this.sb = sb; this.drops = []; this.lumps = []; this.spurts = []; this.marks = []; this.next = 0; this.dirty = false;
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; g.scene.add(m); return m; }, wet = patch(new THREE.MeshStandardMaterial(), { key: 'gore', loose: 1, frag: 'roughT = .14;' });
    this.dropM = inst(new THREE.IcosahedronGeometry(1, 1), wet, DROPS); this.lumpM = inst(new THREE.IcosahedronGeometry(1, 0), wet, LUMPS); this.lumpM.castShadow = true; for (const m of [this.dropM, this.lumpM]) m.setColorAt(0, new THREE.Color());
    const plane = new THREE.PlaneGeometry(1, 1); this.aS = new THREE.InstancedBufferAttribute(new Float32Array(SPLATS * 4), 4); plane.setAttribute('aS', this.aS);
    // aS: seed, kind (0 splash, 1 pool, 2 run down a wall), strength, how dry
    this.splatM = inst(plane, patch(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), { key: 'splat', vertHead: 'attribute vec4 aS; varying vec4 vS; varying vec2 vQ;', begin: 'vQ = uv - .5; vS = aS;', fragHead: 'varying vec4 vS; varying vec2 vQ;', frag: `
      float an = atan(vQ.y, vQ.x), rr = length(vQ) * 2., sd = vS.x * 91.7, edge; if (vS.y < .5) { float sp = vnoise2(vec2(cos(an), sin(an)) * 2.2 + sd) * .62 + vnoise2(vec2(cos(an), sin(an)) * 5. + sd) * .3; edge = .2 + .75 * sp * sp * sp + .05 * vnoise2(vQ * 14. + sd); float sat = smoothstep(.79, .84, vnoise2(vQ * 17. + sd * 3.)) * step(rr, .95 - .3 * vnoise2(vQ * 5. + sd)); if (rr > edge && sat < .5) discard; }
      else if (vS.y < 1.5) { edge = .74 + .2 * (vnoise2(vec2(cos(an), sin(an)) * 1.6 + sd) - .5) + .07 * vnoise2(vQ * 14. + sd); if (rr > edge) discard; } else { float x = vQ.x * 2., w = .22 + .3 * vnoise2(vec2(vQ.y * 5., sd)); if (abs(x) > w * smoothstep(-.5, -.42, vQ.y) * smoothstep(.5, .3, vQ.y) + .1 * step(length(vec2(x, (vQ.y + .4) * 6.)), .7)) discard; edge = 1.; }
      if (vS.z < .999 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > vS.z) discard; diffuseColor.rgb *= mix(1., .55, vS.w) * (vS.y > .5 && vS.y < 1.5 ? mix(1.25, .62, smoothstep(1., .55, rr / edge)) : 1.) * (.8 + .35 * vnoise2(vQ * 9. + sd)); roughT = mix(.1, .55, vS.w); nTex = (vec2(vnoise2(vQ * 11. + sd), vnoise2(vQ * 11. + sd + 7.)) - .5) * .35;` }), SPLATS); this.splatM.setColorAt(0, new THREE.Color()); this.splatM.geometry.attributes.aS.setUsage(THREE.DynamicDrawUsage);
    const S = new Geo(); S.set({ color: '#4a0808', rough: 0.42 }).sphere(0, 0, 0, 1, 12, 0.62); S.set({ color: '#64100e', rough: 0.45 }).tube([0, 0.42, 0], [0, 0.66, 0], 0.86, 0.6, 12); S.set({ color: '#e6dcc4', rough: 0.4 }).tube([0, 0.3, 0], [0.05, 1.15, 0.02], 0.3, 0.26, 9); this.stumpM = inst(S.build(), looseMaterial(), STUMPS);
  }
  get cfg() { return this.sb.cfg.gore; }
  get style() { return this.force || this.cfg.style; }
  tint(c = new THREE.Color()) { return this.style === 'paint' ? c.setHSL(Math.random(), 0.95, 0.5) : c.set(this.cfg.color).multiplyScalar(0.8 + Math.random() * 0.4); }
  ray(o, d, max) { const { R, world } = this.sb.phys, h = world.castRayAndGetNormal(new R.Ray(o, d), max, true, R.QueryFilterFlags.ONLY_FIXED); return h && { t: h.timeOfImpact, at: V(o.x + d.x * h.timeOfImpact, o.y + d.y * h.timeOfImpact, o.z + d.z * h.timeOfImpact), n: V(h.normal.x, h.normal.y, h.normal.z) }; }

  // ── Marks on the ground and walls
  splat(at, n, r, kind = 0, grow = 0, stretch = 1, up = null) {
    const i = this.next++ % SPLATS, m = (this.marks[i] = { at: at.clone().addScaledVector(n, 0.008 + (i % 40) * 0.00022), r, kind, t: 0, grow, stretch, q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n) }); if (up) { const z = n, x = V().crossVectors(up, z).normalize(); m.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)); } else m.q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.random() * 6.283)); this.aS.setXYZW(i, Math.random(), kind, 1, 0); this.splatM.setColorAt(i, this.tint()); this.splatM.instanceColor.needsUpdate = true; this.place(i); return m;
  }
  place(i) { const m = this.marks[i], k = m.grow ? Math.min(1, m.t / m.grow) : 1, s = m.r * (m.grow ? 0.12 + 0.88 * Math.sqrt(k) : 1); this.splatM.setMatrixAt(i, new THREE.Matrix4().compose(m.kind === 2 ? m.at.clone().add(V(0, -s * m.stretch * 0.5, 0)) : m.at, m.q, V(m.kind === 2 ? m.r * 0.3 : s, s * m.stretch, 1))); this.dirty = true; }
  /** Blood leaving a body at `at`, thrown along `dir`. */
  burst(at, dir, k = 1) {
    const C = this.cfg; if (!C.on) return; const many = Math.min(60, Math.round(13 * k * C.blood)) * Math.max(0.35, this.g.parts.amount), f = this.ray(at, V(0, -1, 0), 4), y = f ? f.at.y : at.y - 1.2; for (let i = 0; i < many; i++) { if (this.drops.length >= DROPS) this.drops.shift(); const s = (0.6 + Math.random() * 3.4) * C.spray; this.drops.push({ p: at.clone(), v: V(dir.x * s + rnd(2.2) * C.spray, dir.y * s + 0.4 + Math.random() * 1.9 * C.spray, dir.z * s + rnd(2.2) * C.spray), r: (0.006 + Math.random() * Math.random() * 0.016) * C.size, y, c: this.tint(), t: 0 }); }
    if (this.style === 'real') for (let i = 0; i < 2 + k * 2; i++) this.g.parts.puff(at.x, at.y, at.z, dir.x * 1.6 + rnd(0.8), dir.y * 1.6 + 0.3 + rnd(0.5), dir.z * 1.6 + rnd(0.8), 0.07 * C.size, 0.3 * Math.min(1.4, C.blood), 0.5, 1.3, 1.5, 4);
    if (C.walls && this.sees(at)) { const h = this.ray(at, dir, 3.4 * C.spray); if (h && Math.abs(h.n.y) < 0.5) { const r = (0.35 + Math.random() * 0.45) * C.size * Math.min(1.5, 0.6 + k * 0.4); this.splat(h.at, h.n, r); for (let i = 0; i < 1 + k; i++) this.splat(h.at.clone().add(V(h.n.z * rnd(r * 0.6), rnd(r * 0.3), -h.n.x * rnd(r * 0.6))), h.n, 0.09 * C.size, 2, 3 + Math.random() * 4, 4 + Math.random() * 6, V(0, 1, 0)); } }
  }
  sees(at) { return this.g.camera.position.distanceToSquared(at) < 2500; }
  /** A stain on the skin and clothes, kept in the body's own resting shape so it moves with them. */
  wound(p, at, r) {
    if (!this.cfg.wounds || !p.bq || !p.bp) return; let b = 0, bd = 9; const X = at.x - p.pos.x, Y = at.y - p.pos.y, Z = at.z - p.pos.z; for (let k = 0; k < NB; k++) { const d = Math.hypot(p.bp[k * 3] - X, p.bp[k * 3 + 1] - Y, p.bp[k * 3 + 2] - Z); if (d < bd) { bd = d; b = k; } } const q = p.bq, i = b * 4, h = p.h || 1, l = rot({ x: -q[i], y: -q[i + 1], z: -q[i + 2], w: q[i + 3] }, X - p.bp[b * 3], Y - p.bp[b * 3 + 1], Z - p.bp[b * 3 + 2]), J = (p.rig || PLAIN).J[b]; this.stain(p, [J[0] + l.x / h, J[1] + l.y / h, J[2] + l.z / h], r);
  }
  stain(p, at, r) { const W = p.wounds ? [...p.wounds] : []; W.push(...at, r * this.cfg.size); p.wounds = new Float32Array(W.slice(-32)); }

  // ── Hits
  /** Which limb a hit landed on, from where the joints really are; the trunk gives nothing. */
  limb(p, at) { const B = p.bp; if (!B) return null; const X = at.x - p.pos.x, Y = at.y - p.pos.y, Z = at.z - p.pos.z, d = (a, b, dy = 0) => Math.hypot((B[a * 3] + B[b * 3]) / 2 - X, (B[a * 3 + 1] + B[b * 3 + 1]) / 2 + dy - Y, (B[a * 3 + 2] + B[b * 3 + 2]) / 2 - Z); let best = null, bd = Math.min(d(0, 0), d(1, 1), d(2, 2), d(2, 2, 0.12)) * 0.92; for (const [k, v] of [['head', d(4, 4, 0.09)], ['armL', d(6, 7)], ['foreL', d(7, 8)], ['armR', d(15, 16)], ['foreR', d(16, 17)], ['legL', d(11, 12)], ['shinL', d(12, 13)], ['legR', d(20, 21)], ['shinR', d(21, 22)]]) if (v < bd) { bd = v; best = k; } return best; }
  /** A bullet, blade or bat. Damage adds up on each limb, and once its owner is dead it gives way. */
  hit(p, at, dir, dmg, push = 60, { blade = false, blunt = false } = {}) {
    const C = this.cfg; if (!C.on || p.wizard) return; const k = blunt ? 0.5 : Math.min(2.4, 0.5 + dmg / 45); this.burst(at, dir, k); this.wound(p, at, 0.05 + Math.min(0.1, dmg * 0.0011)); p.bleed = Math.min(14, (p.bleed || 0) + 5); if (!C.limbs || blunt) return;
    const part = this.limb(p, at); if (!part) return; const T = (p.tear ||= {}); T[part] = (T[part] || 0) + dmg * (blade ? 1.5 : Math.min(1.6, Math.max(0.4, push / 70))) * Math.pow(4, (C.ease - 0.5) * 2); if (p.hp <= 0 && p.rag && T[part] >= PARTS[part].hold) this.sever(p, part, dir, part === 'head' && !blade && dmg * (push / 60) > 60 - 40 * C.ease);
  }
  /** Takes a limb off a ragdoll. `burst` leaves nothing of it. */
  sever(p, part, dir = V(0, 1, 0), burst = false) {
    const r = p.rag, P = PARTS[part]; if (!r || !this.cfg.on || !this.cfg.limbs || p.cuts?.some((c) => c.part === part || inside(part, c.part) && c.hide)) return false; (p.cuts ||= []).push({ part, hide: burst && this.cfg.chunks }); const { world } = this.sb.phys, j = r.joints[P.joint]; if (j) { world.removeImpulseJoint(j, true); r.joints[P.joint] = null; } if (part === 'head') r.headless = true;
    const b = r.bodies[P.body], m = b.mass(), at = joint(p, P.from, P.bones[0]), w = V(at[0] + r.origin.x, at[1] + r.origin.y, at[2] + r.origin.z), J = r.rig.J[P.bones[0]]; if (burst && this.cfg.chunks) { b.setEnabled(false); this.chunks(w, dir, 9); } else b.applyImpulse({ x: (dir.x * 2.6 + rnd(1.5)) * m, y: (1.4 + Math.random() * 2) * m, z: (dir.z * 2.6 + rnd(1.5)) * m }, true); r.still = 0; this.stain(p, J, P.r * 2.6); this.burst(w, V(dir.x, 0.5, dir.z), 2.6); if (this.sees(w)) this.g.audio.splat?.(1.3); this.spurts.push({ p, part, t: 0, next: 0 }); return true;
  }
  /** Somebody caught close to an explosion. k: 1 at the middle, 0 at the edge. */
  blast(p, from, k) { const C = this.cfg; if (!C.on || p.hp > 0 || !p.rag) return; const at = V(p.pos.x, p.pos.y + 0.9, p.pos.z), d = at.clone().sub(from).normalize(); this.burst(at, d, 1.5 + k * 3); this.wound(p, at, 0.16); this.wound(p, at.clone().add(V(rnd(0.3), 0.4, rnd(0.3))), 0.13); if (!C.limbs || k < 0.35) return; const n = Math.round((k * 5 + rnd(2)) * (0.4 + C.ease * 1.2)), all = Object.keys(PARTS).sort(() => Math.random() - 0.5); for (let i = 0; i < Math.min(n, 6); i++) this.sever(p, all[i], V(d.x + rnd(1), 0.6, d.z + rnd(1)), all[i] === 'head' && k > 0.7); if (k > 0.55) this.chunks(at, d, Math.round(10 * k)); }
  chunks(at, dir, n) { if (!this.cfg.chunks) return; for (let i = 0; i < n * Math.min(1.6, 0.5 + this.cfg.blood * 0.5); i++) { if (this.lumps.length >= LUMPS) this.lumps.shift(); this.lumps.push({ p: at.clone(), v: V(dir.x * 2 + rnd(5), 1.5 + Math.random() * 3.5, dir.z * 2 + rnd(5)), q: new THREE.Quaternion().random(), w: V(rnd(20), rnd(20), rnd(20)), s: V(0.012 + Math.random() * 0.026, 0.01 + Math.random() * 0.016, 0.012 + Math.random() * 0.024), y: null, c: Math.random() < 0.18 && this.style === 'real' ? new THREE.Color('#d8c9a8') : this.tint(), t: 0 }); } }
  clean() { this.drops = []; this.lumps = []; this.spurts = []; this.marks = []; this.next = 0; this.splatM.count = this.dropM.count = this.lumpM.count = 0; for (const p of this.g.people.everyone) p.wounds = null; }

  update(dt) {
    const C = this.cfg, M = (this._M ||= new THREE.Matrix4()), Q = new THREE.Quaternion(), F = V(0, 0, 1); this.g.cast.blood.value.set(this.style === 'paint' ? new THREE.Color().setHSL((this.g.time * 0.2) % 1, 0.9, 0.35) : C.color).multiplyScalar(1.5);
    if (dt > 0) {
      this.drops = this.drops.filter((d) => { d.t += dt; d.v.y -= 9.81 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y > d.y) return d.t < 4; if (Math.random() < 0.55) this.splat(V(d.p.x, d.y, d.p.z), V(0, 1, 0), d.r * (5 + Math.random() * 9)); return false; });
      this.lumps = this.lumps.filter((l) => { l.t += dt; if (l.stay) return l.t < C.last; l.v.y -= 9.81 * dt; l.p.addScaledVector(l.v, dt); Q.setFromEuler(new THREE.Euler(l.w.x * dt, l.w.y * dt, l.w.z * dt)); l.q.premultiply(Q); if (l.y === null) { const f = this.ray(l.p, V(0, -1, 0), 6); l.y = f ? f.at.y : l.p.y - 1; } if (l.p.y < l.y + 0.012) { l.p.y = l.y + 0.012; if (l.v.y < -1.6) { this.splat(V(l.p.x, l.y, l.p.z), V(0, 1, 0), 0.1 + Math.random() * 0.16); l.v.y *= -0.22; l.v.x *= 0.5; l.v.z *= 0.5; l.w.multiplyScalar(0.4); } else l.stay = true; } return l.t < C.last; });
      this.spurts = this.spurts.filter((s) => { const p = s.p, P = PARTS[s.part]; s.t += dt; s.next -= dt; if (!p.rag || s.t > 5.5 || !C.on) return false; if (s.next <= 0 && this.sees(p.pos)) { s.next = 0.11 + (Math.floor(s.t * 1.25) % 2 ? 0.35 : 0); const a = joint(p, P.from, P.bones[0]), o = p.rag.origin, w = V(a[0] + o.x, a[1] + o.y, a[2] + o.z), b = P.from * 4, d = rot({ x: p.bq[b], y: p.bq[b + 1], z: p.bq[b + 2], w: p.bq[b + 3] }, 0, s.part === 'head' ? 1 : -1, 0); this.burst(w, V(d.x, d.y, d.z), 0.55 * (1 - s.t / 6)); } return true; });
      for (const p of this.g.people.everyone) { if (!(p.bleed > 0) || p.gone) continue; p.bleed -= dt; if (C.on && !p.rag && Math.random() < dt * 5 * C.blood && this.sees(p.pos)) this.drops.push({ p: V(p.pos.x + rnd(0.3), p.pos.y + 0.8, p.pos.z + rnd(0.3)), v: V(rnd(0.4), 0, rnd(0.4)), r: 0.009 * C.size, y: p.pos.y, c: this.tint(), t: 0 }); }
      if (C.on && C.pools) for (const r of this.sb.rags.live) if (r.p.hp <= 0 && !r.p.pooled && r.p.wounds && r.still > 0.5) { r.p.pooled = true; const t = r.bodies[0].translation(), f = this.ray(V(t.x, t.y + 0.2, t.z), V(0, -1, 0), 3); if (f) this.splat(f.at, f.n, (1 + Math.random() * 0.8 + (r.p.cuts?.length || 0) * 0.25) * C.size * Math.min(1.5, 0.5 + C.blood * 0.5), 1, 11); }
      const n = Math.min(SPLATS, this.next); for (let i = 0; i < n; i++) { const m = this.marks[i]; if (!m) continue; const was = m.t; m.t += dt; if (m.grow && was < m.grow) this.place(i); const fade = Math.max(0, Math.min(1, (C.last + 4 - m.t) / 4)), dry = Math.min(1, m.t / 50); if (Math.floor(m.t * 2) !== Math.floor(was * 2) || (fade < 1 && was < C.last + 5)) { this.aS.setZ(i, fade); this.aS.setW(i, dry); this.aS.needsUpdate = true; } } this.splatM.count = n; if (this.dirty) { this.splatM.instanceMatrix.needsUpdate = this.aS.needsUpdate = true; this.dirty = false; }
    }
    const draw = (mesh, list, fn) => { mesh.count = Math.min(list.length, mesh.instanceMatrix.count); for (let i = 0; i < mesh.count; i++) { fn(list[i], i); mesh.setColorAt(i, list[i].c); } if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; };
    draw(this.dropM, this.drops, (d, i) => { const s = d.v.length() || 1; this.dropM.setMatrixAt(i, M.compose(d.p, Q.setFromUnitVectors(F, d.v.clone().divideScalar(s)), V(d.r * 0.8, d.r * 0.8, d.r * (1 + Math.min(3, s * 0.45))))); }); draw(this.lumpM, this.lumps, (l, i) => this.lumpM.setMatrixAt(i, M.compose(l.p, l.q, l.s)));
    let n = 0; const S = this.stumpM, up = V(0, 1, 0); for (const r of this.sb.rags.live) for (const c of r.p.cuts || []) { const P = PARTS[c.part], p = r.p, root = P.bones[0], put = (bone, sg) => { if (n >= STUMPS) return; const a = joint(p, bone, root), i = bone * 4, d = rot({ x: p.bq[i], y: p.bq[i + 1], z: p.bq[i + 2], w: p.bq[i + 3] }, 0, sg, 0), k = P.r * r.h; S.setMatrixAt(n++, M.compose(V(a[0] + r.origin.x, a[1] + r.origin.y, a[2] + r.origin.z), Q.setFromUnitVectors(up, V(d.x, d.y, d.z).normalize()), V(k, k, k))); }, dn = c.part === 'head' ? 1 : -1; if (!p.cuts.some((o) => PARTS[o.part].bones.includes(P.from) && o.hide)) put(P.from, dn); if (!c.hide) put(root, -dn); } S.count = n; if (n) S.instanceMatrix.needsUpdate = true;
  }
}
