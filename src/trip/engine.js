import * as THREE from 'three';
import { EFFECTS, EFFECT, RANGES, defaults, byStage, STYLES, BLENDS } from './effects.js';
import { BUILTIN, blankEffects } from './presets.js';
import { PALETTES, paletteBytes, paletteIndex } from './palettes.js';
import { surfaceFrag, screenFrag, timeFrag } from './shaders.js';
import { QUAD_VERT } from '../core/glsl.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wobble = (t, s) => Math.sin(t * 0.37 + s * 12.9) * 0.6 + Math.sin(t * 0.83 + s * 78.2) * 0.4;
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

// Saves and profiles can be old or hand-edited, so every value is checked on the way in.
export function cleanEffects(raw) {
  const out = blankEffects();
  for (const e of EFFECTS) {
    const src = raw?.[e.id]; if (!src || typeof src !== 'object') continue;
    const d = out[e.id];
    d.on = !!src.on;
    for (const [k, [lo, hi]] of Object.entries(RANGES)) if (Number.isFinite(src[k])) d[k] = clamp(src[k], lo, hi);
    d.style = Math.round(d.style); d.blend = Math.round(d.blend);
    if (isHex(src.colorA)) d.colorA = src.colorA;
    if (isHex(src.colorB)) d.colorB = src.colorB;
    if (PALETTES.some((p) => p.id === src.palette)) d.palette = src.palette;
  }
  return out;
}

export class TripEngine {
  constructor(worldUniforms) {
    this.effects = blankEffects();
    this.presetId = 'custom'; this.presetName = 'Clear sight'; this.edited = false;
    this.dose = 1; this.sober = true;
    this.front = 700; this.calmFlashes = true; this.quality = 2; this.musicLevel = 0; this.time = 0;
    this.live = {}; // eased intensity and running phase of each effect
    for (const e of EFFECTS) this.live[e.id] = { i: 0, out: 0, phase: Math.random() * 20, src: null };
    this.layer = {}; // effects from substances, laid over the player's own settings
    this.U = worldUniforms;
    const pal = new THREE.DataTexture(paletteBytes(), 256, PALETTES.length); // NearestFilter across rows, linear along them, is handled by sampling row centres
    pal.wrapS = THREE.RepeatWrapping; pal.magFilter = pal.minFilter = THREE.LinearFilter; pal.needsUpdate = true;
    this.palTex = pal;
    this.stages = {
      surface: { frag: (l) => surfaceFrag(l, [4, 5, 6, 8][this.quality]) },
      screen: { frag: screenFrag },
      time: { frag: timeFrag },
    };
    for (const s of Object.values(this.stages)) Object.assign(s, { key: null, list: [], material: null, pending: null });
    this.listeners = new Set();
  }

  // ── Control
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed(what) { for (const f of this.listeners) f(what); }
  get active() { return !this.sober && this.dose > 0 && EFFECTS.some((e) => this.effects[e.id].on); }
  get level() { let m = 0; for (const e of EFFECTS) m += Math.min(1, this.live[e.id].out); return clamp(m / 7, 0, 1); }

  wake() { // coming up from clear sight sends the change outward from the player as a wave
    if (this.sober || !EFFECTS.some((e) => this.live[e.id].i > 0.01)) { this.front = 0; for (const e of EFFECTS) this.live[e.id].i = this.effects[e.id].on ? this.effects[e.id].intensity * Math.min(this.dose, 1.5) : 0; }
    this.sober = false;
  }
  loadPreset(p) {
    this.effects = cleanEffects(p.effects); this.presetId = p.id; this.presetName = p.name; this.edited = false;
    this.wake(); this.changed('preset');
  }
  setParam(id, key, value) {
    this.effects[id][key] = value; this.edited = true;
    if (key === 'on' && value) this.wake();
    this.changed('param');
  }
  toggle(id) { this.setParam(id, 'on', !(this.effects[id].on && !this.sober)); }
  normalVision() { this.sober = true; this.layer = {}; this.onSober?.(); this.changed('sober'); }
  resume() { this.wake(); this.changed('sober'); }
  resetEffect(id) { const on = this.effects[id].on; this.effects[id] = { ...defaults(id), on }; this.edited = true; this.changed('preset'); }
  randomizeEffect(id, rnd = Math.random) {
    const p = this.effects[id], skew = () => Math.pow(2, rnd() * 2.4 - 1.2);
    Object.assign(p, { intensity: 0.3 + rnd() * 0.7, speed: rnd() * 2.2 + 0.1, scale: clamp(skew(), 0.25, 4), frequency: clamp(skew(), 0.25, 4), direction: Math.floor(rnd() * 360), style: Math.floor(rnd() * (STYLES.length - 1)), wander: rnd() * rnd(), seed: Math.floor(rnd() * 1000), palette: PALETTES[1 + Math.floor(rnd() * (PALETTES.length - 1))].id, blend: Math.floor(rnd() * BLENDS.length) });
    const hex = () => '#' + new THREE.Color().setHSL(rnd(), 0.9, 0.55).getHexString();
    p.colorA = hex(); p.colorB = hex(); this.edited = true;
  }
  randomize(rnd = Math.random) {
    this.effects = blankEffects();
    const pick = (cat, n) => { const pool = EFFECTS.filter((e) => e.cat === cat); for (let i = 0; i < n; i++) { const e = pool[Math.floor(rnd() * pool.length)]; this.randomizeEffect(e.id, rnd); this.effects[e.id].on = true; } };
    pick('geometry', 2); pick('world', 2); pick('color', 2); pick('organic', 2); pick('motion', 1); pick('space', 1);
    for (const id of ['kaleido', 'corridor', 'tiles', 'droste']) this.effects[id].intensity *= 0.45; // whole-view effects at full strength hide the city
    this.presetId = 'custom'; this.presetName = 'Random mix'; this.edited = true; this.wake(); this.changed('preset');
  }
  serialize() { return { effects: structuredClone(this.effects), presetId: this.presetId, presetName: this.presetName, edited: this.edited, dose: this.dose, sober: this.sober }; }
  restore(s) {
    if (!s) return;
    this.effects = cleanEffects(s.effects); this.presetId = String(s.presetId || 'custom'); this.presetName = String(s.presetName || 'Custom').slice(0, 40);
    this.edited = !!s.edited; this.dose = Number.isFinite(s.dose) ? clamp(s.dose, 0, 1.5) : 1; this.sober = true;
    if (!s.sober) this.wake();
    this.changed('preset');
  }

  // ── Per frame
  modulate(p, live) {
    const t = this.time, fast = this.calmFlashes ? 1.6 : 4; // caps how quickly brightness can swing
    let k = 1;
    if (p.style === 1) k = 0.62 + 0.38 * Math.sin(live.phase * 0.7);
    else if (p.style === 2) k = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * Math.min(fast, 1.4 * p.speed + 0.2) * 2), 2);
    else if (p.style === 3) k = 0.7 + 0.3 * wobble(t, p.seed + 3);
    else if (p.style === 4) { const b = (t * 1.1) % 1; k = 0.55 + 0.45 * (Math.exp(-b * 9) + 0.7 * Math.exp(-Math.abs(b - 0.28) * 11)); }
    else if (p.style === 5) k = 0.3 + 0.9 * this.musicLevel;
    if (p.wander) k *= 1 + p.wander * 0.55 * wobble(t, p.seed + 9);
    return clamp(k, 0, 1.4);
  }
  update(dt) {
    this.time += dt;
    this.front = Math.min(700, this.front + dt * (40 + this.front * 1.1));
    const ease = 1 - Math.exp(-dt * 1.9);
    for (const e of EFFECTS) {
      const p = this.effects[e.id], l = this.live[e.id];
      const own = this.sober || !p.on ? 0 : p.intensity * Math.min(this.dose, 1.5), o = this.layer[e.id], target = Math.max(own, o?.intensity || 0); if (own || o) l.src = o && o.intensity > own ? o : p; const q = (l.src ||= p);
      l.i += (target - l.i) * ease; if (Math.abs(l.i - target) < 0.002) l.i = target;
      l.phase += dt * q.speed;
      l.out = l.i > 0 ? l.i * this.modulate(q, l) : 0;
      l.live = l.i > 0 || target > 0;
    }
    const w = byStage('world'); let any = 0, big = 0;
    w.forEach((e, i) => {
      const l = this.live[e.id]; this.pack(e, this.U.wA.value[i], this.U.wB.value[i]);
      if (l.out > 0.0005) { any = 1; if (['fold', 'scale', 'horizon', 'twist', 'lean', 'melt', 'stretch'].includes(e.id)) big = 1; }
    });
    this.U.uWarpOn.value = any; this.U.uFront.value = this.front; this.bigWarp = big; this.anyWarp = any;
  }
  pack(e, A, B, C, D) {
    const l = this.live[e.id], p = l.src || this.effects[e.id], w = p.wander, t = this.time;
    const a = (p.direction + w * 90 * wobble(t * 0.5, p.seed + 1)) * Math.PI / 180;
    A.set(l.out, l.phase, p.scale * (1 + w * 0.4 * wobble(t * 0.6, p.seed + 2)), p.frequency * (1 + (w * 0.0)));
    B.set(Math.cos(a), Math.sin(a), p.seed, 0);
    if (C) {
      this._c ||= new THREE.Color();
      this._c.set(p.colorA); C.set(this._c.r, this._c.g, this._c.b, paletteIndex(p.palette));
      this._c.set(p.colorB); D.set(this._c.r, this._c.g, this._c.b, p.blend);
    }
  }
  value(id) { return this.live[id].out * Math.min(1, this.front / 250); }
  phase(id) { return this.live[id].phase; }

  // Builds a shader holding only the effects in use, and keeps the old one on screen until the new one has compiled.
  stage(name, renderer, shared, quadScene, camera) {
    const s = this.stages[name], list = byStage(name).filter((e) => this.live[e.id].live);
    const key = list.map((e) => e.id).join() + '|' + this.quality;
    if (key !== s.key && !s.pending) {
      if (!list.length) { s.material?.dispose(); s.material = null; s.list = []; s.key = key; } else {
        const vecs = () => list.map(() => new THREE.Vector4());
        const material = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: s.frag(list), depthTest: false, depthWrite: false, uniforms: { ...shared, uPal: { value: this.palTex }, fA: { value: vecs() }, fB: { value: vecs() }, fC: { value: vecs() }, fD: { value: vecs() } } });
        const mesh = new THREE.Mesh(quadScene.children[0].geometry, material), sc = new THREE.Scene(); mesh.frustumCulled = false; sc.add(mesh);
        const done = () => { s.material?.dispose(); s.material = material; s.list = list; s.key = key; s.pending = null; };
        s.pending = renderer.compileAsync(sc, camera).then(done, done);
      }
    }
    if (!s.material) return null;
    const u = s.material.uniforms;
    s.list.forEach((e, i) => this.pack(e, u.fA.value[i], u.fB.value[i], u.fC.value[i], u.fD.value[i]));
    return s.material;
  }
}
export { BUILTIN, EFFECT, EFFECTS };
