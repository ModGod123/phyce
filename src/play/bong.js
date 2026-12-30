import * as THREE from 'three';
import { L } from '../core/geo.js';
import { patch } from '../core/materials.js';
import { STRAINS, FLOWERS } from './items.js';
import { glassMaterial, ringMaterial } from './glass.js';
import { ROOM } from '../story/places.js';
import { Fluff } from './desk.js';
import { RollTable, band } from './roll.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (k) => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** Where the mat lies on the coffee table: x to your right, y up, z towards you, in metres at real size. */
export const BONG = V(ROOM.x - 0.185, ROOM.y + 0.4125, ROOM.z + 0.2);
const MAT = 0.004, AX = V(0, MAT, -0.03), DIR = V(0.8, 0, 0.6), STEM0 = AX.clone().addScaledVector(DIR, 0.012).add(V(0, 0.024, 0)), JOINT = AX.clone().addScaledVector(DIR, 0.086).add(V(0, 0.116, 0)), UP = JOINT.clone().sub(STEM0).normalize(), SEAT = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), UP), LIP = AX.clone().add(V(0, 0.316, 0)), REST = V(0.088, MAT + 0.026, 0.085), MILL = V(0.16, MAT, 0.024), JUG = V(-0.165, MAT, -0.035), POKE = V(-0.03, MAT + 0.003, 0.108), FIRE = V(-0.165, MAT + 0.007, 0.088), HEAD = JOINT.clone().addScaledVector(UP, 0.04);
// Outline of the glass, radius by height, and the same thing read back as a radius
/** Rounds off a hand-drawn outline: n points between each pair, on a curve through all of them. */
const sweep = (P, n) => { const o = []; for (let k = 0; k < P.length - 1; k++) { const a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)]; for (let i = 0; i < n; i++) { const t = i / n; o.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } } return [...o, P.at(-1)]; };
const GLASS = [[0, 0], ...sweep([[0.053, 0], [0.0565, 0.004], [0.0585, 0.02], [0.056, 0.04], [0.045, 0.07], [0.031, 0.097], [0.0235, 0.118], [0.021, 0.14], [0.0205, 0.17], [0.0205, 0.296], [0.0222, 0.304], [0.0232, 0.311], [0.0218, 0.316]], 4)];
// The bowl on its slide: how wide it is inside at each height, and where the rim is
const BOWL = sweep([[0.005, 0.0195], [0.0088, 0.0222], [0.0128, 0.0268], [0.0156, 0.032], [0.0172, 0.038], [0.0176, 0.0415]], 5), RIM = 0.0372, wide = (y) => { for (let k = 1; k < BOWL.length; k++) if (y <= BOWL[k][1]) return lerp(BOWL[k - 1][0], BOWL[k][0], clamp((y - BOWL[k - 1][1]) / (BOWL[k][1] - BOWL[k - 1][1] || 1), 0, 1)); return 0.0176; };
const inner = (y) => { for (let k = 2; k < GLASS.length; k++) if (y <= GLASS[k][1]) { const [r0, y0] = GLASS[k - 1], [r1, y1] = GLASS[k]; return lerp(r0, r1, (y - y0) / (y1 - y0 || 1)) * 0.93; } return 0.02; }, waterTop = (w) => 0.008 + w * 0.074;
/** The two bowls. hits is how many full chambers one packing is good for. */
const BOWLS = { snapper: { name: 'Snapper', about: 'Small bowl. One clean hit and it’s gone', hits: 1.05, color: '#ff9a4a' }, party: { name: 'Party bowl', about: 'Packed deep. Three hits, or two big ones', hits: 3, color: '#8d5bff' } };
const PINCH = 34; // flakes in one pinch
const STEPS = { water: 'Fill it', grind: 'Grind', load: 'Load', tamp: 'Tamp', seat: 'Seat the bowl', light: 'Light', draw: 'Draw', lift: 'Pull the bowl', clear: 'Clear it', hold: 'Hold', blow: 'Breathe out' };
const SAY = [[0.88, 'Clean as a whistle'], [0.74, 'Milky and smooth'], [0.56, 'A decent rip'], [0.36, 'A bit harsh'], [0, 'Mostly coughing']];
export const grade = (s) => ({ water: band(s.water, 0.5, 0.82, 0.4), grind: band(s.turns, 5, 9.5, 4.5), load: band(s.loaded, 0.7, 1.05, 0.6), tamp: band(s.taps, 2, 4, 3), milk: band(s.smoke, 0.62, 0.94, 0.5), clear: clamp(s.cleared, 0, 1), flame: clamp(1 - Math.max(0, (s.scorch || 0) - 0.9) / 2.2, 0, 1), hold: band(s.held, 2, 5, 3) });
export const total = (g) => { const w = { water: 1, grind: 0.9, load: 0.8, tamp: 0.6, milk: 1.6, clear: 1.4, flame: 0.9, hold: 1 }; let a = 0, b = 0; for (const k in w) { a += w[k] * g[k]; b += w[k]; } return a / b; };
/** How rough a hit is on the throat. One or more and you cough. */
export const harsh = (s) => (s.smoke > 0.98 ? 1 : 0) + (s.water < 0.3 || s.water > 0.98 ? 0.7 : 0) + (s.held > 5.6 ? 0.8 : 0) + ((s.scorch || 0) > 1.6 ? 0.4 : 0);

/** Packing and smoking a bong on the coffee table, from filling the water to blowing rings. */
export class BongTable extends RollTable {
  constructor(g) { super(g, BONG); }
  get words() { return { title: 'The bong', prompt: 'Pack the bong', go: 'Start', use: 'Take another hit', again: 'Pack a fresh bowl', steps: STEPS, picks: [['Flower', FLOWERS, 'strain'], ['Bowl', BOWLS, 'size']], parts: { water: 'Water', grind: 'Grind', load: 'Load', tamp: 'Packing', milk: 'Milk', clear: 'Clearing', flame: 'Flame', hold: 'Hold' }, advice: { water: 'Fill it until the stem is covered, no higher.', grind: 'Stop grinding while it is still fluffy.', load: 'Fill the bowl level with the rim.', tamp: 'Two to four light presses. It still has to breathe.', milk: 'Let go when the glass turns white, before it goes stale.', clear: 'Pull the bowl and clear it in one go. Smoke left standing goes stale.', flame: 'Take the lighter away once the bowl glows. It keeps burning by itself.', hold: 'Two to five seconds is enough.' } }; }
  get order() { return Object.keys(STEPS); }
  get S() { return BOWLS[this.size] || BOWLS.party; }
  get canUse() { return this.s.amount > 0.12; }

  // ── The things on the mat
  furnish() {
    this.size = 'party'; const steel = { color: '#d3d8da', metal: 0.8, rough: 0.26 }, gold = { color: '#d9a83a', metal: 0.85, rough: 0.3 }, rim = { color: '#1c6f64', rough: 0.08, metal: 0.25 }, use = (m, mat, order = 0) => { m.material = mat; m.renderOrder = order; m.receiveShadow = false; return m; };
    this.glass = glassMaterial('#9fe6d8', 0.05, 0.82); this.wet = glassMaterial('#6fc8e6', 0.34, 0.8, THREE.DoubleSide, 0.35); this.frost = glassMaterial('#e6f7ff', 0.34, 0.98, THREE.FrontSide, 0.7);
    this.mesh('mat', (G) => { G.set({ color: '#4a3678', layer: L.weave, rough: 0.95 }).box(0, 0, 0.005, 0.43, MAT, 0.27, { faces: 'nsewt' }); const st = { color: '#e0a83e', rough: 0.7 }; for (let k = 0; k < 70; k++) for (const z of [0.133, -0.123]) G.tb(st, [-0.2065 + k * 0.006, MAT + 0.0002, z], [-0.2025 + k * 0.006, MAT + 0.0002, z], 0.0007, 0.0007, 6); for (let k = 0; k < 42; k++) for (const x of [0.207, -0.207]) G.tb(st, [x, MAT + 0.0002, -0.119 + k * 0.006], [x, MAT + 0.0002, -0.115 + k * 0.006], 0.0007, 0.0007, 6); });
    // Glass: the clear body, then the solid parts that give it an edge
    use(this.mesh('body', (G) => G.turn({ color: '#bfe9e2', rough: 0.14, metal: 0.05 }, GLASS.slice(1), { x: AX.x, y: AX.y, z: AX.z, n: 72 })), this.glass, 6); use(this.mesh('wall', (G) => G.turn({}, GLASS.slice(1).map(([a, b]) => [a * 0.945, Math.max(0.0036, b)]), { x: AX.x, y: AX.y, z: AX.z, n: 60 })), glassMaterial('#cdf3ea', 0.015, 0.42, THREE.BackSide, 0.5), 5);
    { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), g = x.createRadialGradient(128, 128, 20, 128, 128, 126); g.addColorStop(0, 'rgba(120,255,226,.5)'); g.addColorStop(0.55, 'rgba(90,220,200,.22)'); g.addColorStop(1, 'rgba(60,200,180,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.lineCap = 'round'; for (let k = 0; k < 46; k++) { const a = rnd(k) * TAU, d = 20 + rnd(k + 9) * 74, w = 0.3 + rnd(k + 4) * 0.7; x.strokeStyle = `rgba(210,255,240,${0.1 + 0.28 * rnd(k + 2)})`; x.lineWidth = 1 + rnd(k + 6) * 4; x.beginPath(); x.arc(128 + Math.cos(a) * d * 0.3, 128 + Math.sin(a) * d * 0.3, d, a, a + w); x.stroke(); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = (this.m.caustic = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2).rotateX(-Math.PI / 2), patch(new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }), { lit: false, key: 'gauge' }))); m.position.set(AX.x + 0.022, MAT + 0.0005, AX.z + 0.012); m.renderOrder = 1; m.frustumCulled = false; this.root.add(m); } // light thrown onto the mat through the glass and the water
    this.mesh('trim', (G) => { const at = { x: AX.x, y: AX.y, z: AX.z, n: 48 }; G.turn({ color: '#2c7f73', rough: 0.65 }, [[0, 0.0004], [0.053, 0.0004], [0.0568, 0.0032], [0.0572, 0.007], [0.0552, 0.0068], [0.05, 0.004], [0, 0.0034]], at); G.turn(rim, [[0.0205, 0.309], [0.0238, 0.3095], [0.0244, 0.313], [0.0228, 0.3172], [0.0205, 0.3165]], at); for (const y of [0.121, 0.127, 0.215, 0.2205, 0.226]) G.ringY(rim, y < 0.2 ? 0.0232 : 0.0211, AX.y + y, 0.0013, 40, AX.x, AX.z); for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; G.set(rim).sphere(AX.x + Math.cos(a) * 0.0172, AX.y + 0.151, AX.z + Math.sin(a) * 0.0172, 0.0052, 10); } for (let k = 0; k < 16; k++) { const a = rnd(k) * TAU, y = 0.026 + rnd(k + 7) * 0.05, r = inner(y) / 0.93; G.set({ color: k % 3 ? '#ffc629' : '#ff5597', rough: 0.1 }).sphere(AX.x + Math.cos(a) * r, AX.y + y, AX.z + Math.sin(a) * r, 0.0024 + rnd(k + 3) * 0.0016, 8); } });
    this.mesh('stem', (G) => { const p = (k) => STEM0.clone().lerp(JOINT, k).toArray(); G.tb({ color: '#9fe0d6', rough: 0.05, metal: 0.2 }, p(0), p(0.86), 0.0056, 0.0056, 20); G.tb(rim, p(0.82), p(1), 0.0088, 0.0098, 22); G.tb(rim, p(0.985), p(1.02), 0.0108, 0.0108, 22); });
    // The bowl on its slide, with a glass handle
    this.slide = new THREE.Group(); this.root.add(this.slide); this.blow(); this.bed = new Fluff(520, this.slide); this.fluff = new Fluff(420, this.root);
    this.mesh('stand', (G) => { G.turn({ color: '#6a4428', layer: L.veneer, rough: 0.38 }, sweep([[0.0074, 0.0125], [0.0125, 0.0122], [0.0175, 0.0095], [0.0205, 0.0035], [0.0212, 0]], 5), { x: REST.x, y: MAT, z: REST.z, n: 48 }); G.ringY({ color: '#d9a83a', metal: 0.9, rough: 0.25 }, 0.0204, MAT + 0.0045, 0.0007, 48, REST.x, REST.z); });
    // Jug and stream
    this.mesh('jug', (G) => { const c = { color: '#e9e2d0', rough: 0.25 }; G.turn(c, [[0, 0], [0.03, 0], [0.037, 0.006], [0.041, 0.035], [0.036, 0.075], [0.031, 0.098], [0.0345, 0.114], [0.032, 0.114], [0.0285, 0.098], [0.033, 0.074], [0.038, 0.035], [0.034, 0.008], [0, 0.005]], { n: 40 }); G.tb(c, [0.026, 0.104, 0], [0.046, 0.117, 0], 0.012, 0.0045, 14); let p = [-0.034, 0.094, 0]; for (let k = 1; k <= 28; k++) { const a = (k / 28) * Math.PI, n = [-0.034 - Math.sin(a) * 0.031, 0.062 + Math.cos(a) * 0.032, 0]; G.tb(c, p, n, 0.0048, 0.0048, 10); p = n; } for (const y of [0.03, 0.04]) G.ringY({ color: '#2f6f9a', rough: 0.3 }, 0.041 - (y > 0.035 ? 0.0004 : 0), y, 0.0012, 40); G.tb({ color: '#8fd0e4', rough: 0.5 }, [0, 0.085, 0], [0, 0.09, 0], 0.0295, 0.0295, 30); });
    use(this.mesh('stream', (G) => G.tb({ color: '#cfeef6', rough: 0.02 }, [0, 0, 0], [0, -1, 0], 0.0042, 0.0028, 12)), this.wet, 5);
    // Poker and lighter
    this.mesh('poke', (G) => { G.tb(steel, [0, 0, 0], [0.075, 0, 0], 0.0016, 0.0016, 10); G.tb(steel, [-0.004, 0, 0], [0, 0, 0], 0.0062, 0.0062, 18); G.tb({ color: '#6a4428', layer: L.veneer, rough: 0.4 }, [0.06, 0, 0], [0.105, 0, 0], 0.0042, 0.005, 20); });
    this.mesh('lighter', (G) => { G.set({ color: '#ff7a1e', rough: 0.2 }).box(0, -0.074, 0, 0.0245, 0.056, 0.0125, { faces: 'nsewtb' }); for (const s of [-1, 1]) G.tb({ color: '#ff7a1e', rough: 0.2 }, [s * 0.0122, -0.074, 0], [s * 0.0122, -0.018, 0], 0.0062, 0.0062, 14); G.set(steel).box(0.003, -0.018, 0, 0.017, 0.016, 0.0118, { faces: 'nsewtb' }); G.tb({ color: '#4a4f52', metal: 0.9, rough: 0.5 }, [-0.009, -0.0085, -0.005], [-0.009, -0.0085, 0.005], 0.0058, 0.0058, 18); G.bx({ color: '#c4161f', rough: 0.4 }, -0.012, -0.0165, 0, 0.012, 0.004, 0.009); G.bx({ color: '#ffe9a8', rough: 0.6 }, 0, -0.046, 0.0064, 0.017, 0.022, 0.0004); });
    const gas = (c, k) => { const m = patch(new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), { lit: false, key: 'glow' }); m.color.multiplyScalar(k); return m; }; this.mesh('flame', (G) => G.turn({ color: '#ffffff' }, [[0.0014, 0], [0.0042, 0.004], [0.005, 0.009], [0.0036, 0.018], [0.0014, 0.028], [0, 0.034]], { n: 18 })).material = gas('#ff8a2a', 2.2); this.mesh('core', (G) => G.turn({ color: '#ffffff' }, [[0.0016, 0], [0.0028, 0.004], [0.002, 0.012], [0, 0.02]], { n: 14 })).material = gas('#ffe9b8', 2.6); this.m.flame.renderOrder = this.m.core.renderOrder = 8;
    // Smoke in the glass: two slowly turning layers of cloud. Rings: a few that drift off and fade
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = 'rgba(255,255,255,.72)'; x.fillRect(0, 0, 256, 128); for (let k = 0; k < 150; k++) { const a = rnd(k) * 256, b = rnd(k + 300) * 128, r = 12 + rnd(k + 600) * 30; for (const o of [-256, 0, 256]) for (const q of [-128, 0, 128]) { const gr = x.createRadialGradient(a + o, b + q, 0, a + o, b + q, r); gr.addColorStop(0, 'rgba(255,255,255,.17)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(a + o - r, b + q - r, r * 2, r * 2); } }
    this.fog = [0, 1].map((k) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 + k, 1.2); t.colorSpace = THREE.SRGBColorSpace; const m = patch(new THREE.MeshBasicMaterial({ map: t, color: k ? '#cfd6d8' : '#e9eeee', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), { lit: false, key: 'gauge' }); use(this.mesh('fog' + k, (G) => G.tb({}, [0, 0, 0], [0, 0.01, 0], 0.001, 0.001, 3)), m, 3 + k); return t; });
    this.rings = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0062, 14, 64), ringMaterial()); m.visible = false; m.frustumCulled = false; this.g.scene.add(m); return m; });
    this.fizz = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0021, 7, 5), this.frost, 40); this.fizz.count = 0; this.fizz.frustumCulled = false; this.fizz.renderOrder = 5; this.root.add(this.fizz);
    this.mill(steel, gold); this.s ||= { amount: 0, water: 0 }; this.sow();
  }
  /** Ground flower in the grinder, a pinch of it, and whatever is in the bowl. */
  sow() { const S = STRAINS[this.strain]; this.bed.dye(S); this.fluff.dye(S); this.packed(true); }
  choose(k, v) { super.choose(k, v); if (k === 'size') this.blow(); }
  /** The bowl: thick clear glass with ribbons of color wound through the wall, a glass screen at the bottom, a horn to hold it by and a frosted joint. */
  blow() {
    const c = this.S.color, dark = '#' + new THREE.Color(c).multiplyScalar(0.45).getHexString(), out = sweep([[0.0072, 0.006], [0.0074, 0.0125], [0.0098, 0.0172], [0.015, 0.0236], [0.0186, 0.032], [0.0198, 0.0392]], 6), at = (y) => { for (let k = 1; k < out.length; k++) if (y <= out[k][1]) return lerp(out[k - 1][0], out[k][0], (y - out[k - 1][1]) / (out[k][1] - out[k - 1][1] || 1)); return out.at(-1)[0]; };
    this.mesh('bowl', (G) => {
      G.turn({ color: '#dfeeee', rough: 0.62 }, [[0.0034, -0.022], [0.0061, -0.022], [0.0074, 0.0045], [0.0072, 0.0064]], { n: 36 }); G.ringY({ color: c, rough: 0.06 }, 0.0076, 0.0066, 0.0011, 40); G.ringY({ color: dark, rough: 0.05 }, 0.0187, 0.0408, 0.00125, 60);
      for (let k = 0; k < 12; k++) { let p = null; for (let i = 0; i <= 22; i++) { const u = i / 22, y = lerp(0.0085, 0.0392, u), a = (k / 12) * TAU + u * 0.9, q = at(y) * 0.962, n = [Math.cos(a) * q, y, Math.sin(a) * q]; if (p) G.tb({ color: k % 2 ? c : dark, rough: 0.05, glow: 0.05 }, p, n, 0.0004 + 0.00075 * (1 - u), 0.0004 + 0.00075 * (0.955 - u), 7); p = n; } }
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; G.set({ color: '#cfe6ea', rough: 0.08 }).sphere(Math.cos(a) * 0.0031, 0.0194, Math.sin(a) * 0.0031, 0.0016, 10, 0.7); } G.set({ color: '#cfe6ea', rough: 0.08 }).sphere(0, 0.0196, 0, 0.0016, 10, 0.7);
      let p = [0.0172, 0.0295, 0]; for (let k = 1; k <= 14; k++) { const u = k / 14, n = [0.0172 + u * 0.0175, 0.0295 + 0.011 * u * u, 0]; G.tb({ color: k % 4 < 2 ? c : dark, rough: 0.05 }, p, n, lerp(0.0042, 0.0026, (k - 1) / 14), lerp(0.0042, 0.0026, u), 18); p = n; } G.set({ color: '#ffd45a', rough: 0.04 }).sphere(...p, 0.0043, 18); G.ringY({ color: dark, rough: 0.05 }, 0.0032, p[1] - 0.0032, 0.0008, 20, p[0], 0);
    }, this.slide);
    const m = this.mesh('bowlglass', (G) => { G.turn({}, [...out, [0.0192, 0.0414], [0.0178, 0.0414]], { n: 64 }); }, this.slide); m.material = this.clear ||= glassMaterial('#e2f6fa', 0.24, 0.85, THREE.FrontSide); m.material.color?.set(c).lerp(new THREE.Color('#ffffff'), 0.35); m.renderOrder = 4; m.receiveShadow = false;
    const w = this.mesh('bowlwall', (G) => { G.turn({}, BOWL, { n: 56 }); }, this.slide); w.material = this.clear2 ||= glassMaterial('#e2f6fa', 0.03, 0.5, THREE.BackSide, 0.6); w.renderOrder = 3; w.receiveShadow = false;
  }
  /** Fills the bowl flake by flake: some against the glass all the way up, the rest heaped on top. What has burned goes black, then grey. */
  packed(now) {
    const s = this.s, A = clamp(now ? (this.shown = s.amount) : this.shown, 0, 1.25), t = Math.min(4, s.taps || 0), c = s.char || 0, key = Math.round(A * 90) + '|' + Math.round(c * 14) + '|' + t; if (!now && key === this.packKey) return; this.packKey = key; const F = this.bed, P = V(); F.start();
    const ash = A < 0.03, top = ash ? 0.0212 : lerp(0.0225, RIM, Math.min(1, A)) - t * 0.0003, dome = ash ? 0.0004 : 0.0026 + Math.max(0, A - 0.9) * 0.014 - t * 0.0006, n = ash ? 26 : Math.round(150 + 370 * Math.min(1, A)), side = Math.round(n * (ash ? 0 : 0.42));
    for (let k = 0; k < n; k++) { const a = k * 2.39996; if (k < side) { const u = (k + 0.5) / side, y = lerp(0.0205, top, u ** 0.75), q = Math.max(0.001, wide(y) - 0.0016); F.put(P.set(Math.cos(a) * q, y, Math.sin(a) * q), 0.95, 0, clamp(c * 1.5 - (top - y) * 260, 0, 1)); } else { const u = (k - side + 0.5) / (n - side), d = Math.sqrt(u), q = Math.max(0.001, wide(top) - 0.0012) * d; F.put(P.set(Math.cos(a) * q, top + dome * (1 - d * d) + (rnd(k + 40) - 0.35) * 0.0017 * (1 - t * 0.17), Math.sin(a) * q), 1.02 - t * 0.04, 0, ash ? 1 : clamp(c * (0.55 + 0.9 * rnd(k + 7)), 0, 1)); } }
    F.end(); F.mesh.material.u.uTop.value = top + dome + 0.001;
  }
  /** Water, and the space above it that the smoke fills. */
  pourTo(w, force) { const y = waterTop(w); if (!force && Math.abs(y - (this.wy || 0)) < 0.0006) return; this.wy = y; const at = { x: AX.x, y: AX.y, z: AX.z, n: 44 }, side = Array.from({ length: 12 }, (_, k) => { const h = lerp(0.0045, y, k / 11); return [inner(h) * 0.985, h]; }); this.mesh('water', (G) => G.turn({ color: '#8fd4e6', rough: 0.6 }, [[0.002, 0.0045], ...side, [0.03, y], [0.012, y], [0.002, y]], at)); this.m.water.material = this.wet; this.m.water.renderOrder = 2; this.fogTo(this.fy || 0, true); }
  fogTo(top, force) { if (!force && Math.abs(top - (this.fy || 0)) < 0.003) return; this.fy = top; const lo = (this.wy || 0.01) + 0.001, hi = Math.max(lo + 0.004, top); for (let i = 0; i < 2; i++) this.mesh('fog' + i, (G) => G.turn({}, [...Array.from({ length: 16 }, (_, k) => { const h = lerp(lo, hi, k / 15); return [inner(h) * (i ? 0.62 : 0.955), h]; }), [0, hi]], { x: AX.x, y: AX.y, z: AX.z, n: 40 })); }

  // ── Starting and stopping
  fresh() { const s = (this.s = { turns: 0, water: 0, loaded: 0, amount: 0, taps: 0, smoke: 0, cleared: 0, held: 0, char: 0, scorch: 0 }); Object.assign(this, { i: -1, step: 'pick', held: null, tipK: 0, falls: [], spilt: [], shown: 0, pinchAt: V(), push: 0, turnA: 0, lidK: 0, lit: 0, tries: 0, lungs: 0, chamber: 0, spin: 0, jolt: 0, coughs: 0, done: null, lastA: null, downT: 0, glow: 0, suck: 0 }); this.where = { p: REST.clone(), q: new THREE.Quaternion() }; this.pourTo(s.water, true); this.fogTo(0, true); this.packed(true); this.g.emit('roll'); }
  /** The bowl still has something in it: same water, straight back to the flame. */
  light() { Object.assign(this.s, { smoke: 0, cleared: 0, held: 0, scorch: 0 }); Object.assign(this, { i: this.order.indexOf('seat') - 1, done: null, lungs: 0, chamber: 0, lit: 0, tries: 0, coughs: 0, glow: 0, suck: 0 }); this.next(); }
  next() { super.next(); if (this.step === 'hold') this.g.audio.inhale(); if (this.step === 'blow') { const n = Math.floor(harsh(this.s) + 0.3); if (n) this.cough(1 + n * 2); } if (this.step === 'lift' || this.step === 'done') this.lit = 0; }
  finish() {
    this.step = 'done'; const g = this.g, s = this.s, parts = grade(s), q = total(parts) * (this.coughs ? 0.86 : 1); this.done = { q, parts, name: SAY.find(([v]) => q >= v)[1], strain: STRAINS[this.strain].name, size: this.S.name }; this.best = Math.max(this.best || 0, q); g.sb.body.take('joint', clamp(0.25 + s.smoke * s.cleared * (0.75 + 0.35 * q), 0.25, 1.35), 1, this.strain); g.emit('caption', STRAINS[this.strain].about + '.', 5200); g.audio.chime(); g.emit('roll');
  }
  cough(n) { this.coughs += n; const a = this.g.audio; for (let k = 0; k < n; k++) setTimeout(() => { if (!this.on) return; this.jolt = 1; a.hit('steps', 520 + Math.random() * 200, 0.8, 0.13, 1.5); a.hit('steps', 1700, 1.2, 0.08, 0.8); this.puffs(7, 1.6); this.lungs = Math.max(0, this.lungs - 0.06); }, 260 + k * 330 + Math.random() * 90); }

  // ── The mouse. Things are held on an upright sheet, so that up is up.
  world(v) { return v.clone().applyQuaternion(this.root.quaternion).add(this.at); }
  point(dt) {
    const C = this.eye || this.g.camera, P = this.p, zp = { water: AX.z, load: 0.066, tamp: REST.z, seat: 0.05, light: HEAD.z + 0.012, draw: HEAD.z + 0.012, lift: JOINT.z + 0.02 }[this.step] ?? 0.04; this.ray.setFromCamera({ x: this.mx || 0, y: this.my ?? -0.1 }, C); const o = this.ray.ray.origin.clone().sub(this.at), d = this.ray.ray.direction, dz = -d.z; if (Math.abs(dz) < 0.05) return; const t = (zp + o.z) / dz; if (t < 0) return;
    const x = clamp(-(o.x + d.x * t), -0.22, 0.22), y = clamp(o.y + d.y * t, MAT, 0.4); if (dt > 0) { P.dx = x - P.x; P.dy = y - (P.y || 0); } P.x = x; P.y = y; P.z = zp;
  }
  /** Is the pointer over this spot, as you see it? r is a share of the screen's height. */
  over(v, r = 0.13) { const q = this.world(v).project(this.eye || this.g.camera), a = (this.eye || this.g.camera).aspect || 1.7; return Math.hypot((q.x - (this.mx || 0)) * a, q.y - (this.my || 0)) < r * 2; }
  touch() {
    const a = this.g.audio, st = this.step; this.downT = this.t; this.lastA = null;
    if (st === 'load' && this.over(MILL.clone().add(V(0, 0.01, 0)), 0.2)) { this.held = 'pinch'; a.hit('steps', 2600, 1, 0.08, 0.3); }
    else if (st === 'tamp' && this.over(REST.clone().add(V(0, 0.03, 0)), 0.18) && this.push < 0.3) { this.push = 1; this.s.taps++; a.hit('steps', 800, 1.4, 0.07, 0.5); this.packed(true); }
    else if (st === 'seat' && this.over(REST.clone().add(V(0, 0.03, 0)), 0.16)) { this.held = 'slide'; a.hit('steps', 3600, 3, 0.05, 0.4); }
    else if (st === 'lift' && this.over(HEAD, 0.18)) { this.held = 'slide'; a.hit('steps', 3000, 4, 0.06, 0.6); }
    else if (st === 'light') { this.tries++; for (let k = 0; k < 9; k++) { const p = this.world(this.flameAt()); this.g.parts.puff(p.x, p.y, p.z, (Math.random() - 0.5) * 0.5, Math.random() * 0.4, (Math.random() - 0.5) * 0.5, 0.0022, 0.95, 0.12 + Math.random() * 0.15, 1, 1, 0); } a.hit('steps', 5200, 2, 0.05, 1); if (this.tries > 1) { this.lit = 1; a.hit('steps', 900, 0.4, 0.5, 0.3); this.next(); } else this.g.emit('rollTick', 'Just sparks. Again.'); }
    else if (st === 'hold') this.next();
  }
  let() {
    const a = this.g.audio, st = this.step, s = this.s, was = this.held; this.held = null;
    if (st === 'load' && was === 'pinch') { const hit = this.over(REST.clone().add(V(0, 0.04, 0)), 0.19); if (hit) { s.amount = Math.min(1.25, s.amount + 0.21); s.loaded = s.amount; a.hit('steps', 1500, 1, 0.06, 0.3); } this.drop(hit); }
    else if (st === 'seat' && was === 'slide' && this.over(JOINT.clone().addScaledVector(UP, 0.02), 0.2)) { a.glass(); this.next(); }
    else if (st === 'draw' && this.chamber > 0.2) { s.smoke = this.chamber; this.next(); }
    else if (st === 'clear' && this.lungs > s.smoke * 0.3) { s.cleared = Math.min(1, this.lungs / s.smoke); this.next(); }
    else if (st === 'blow' && this.t - this.downT < 0.24 && this.lungs > 0.04) this.ring();
  }

  /** Your fingers open: the pinch comes apart and rains down, into the bowl or onto the mat. */
  drop(hit) {
    const P = this.p; for (let k = 0; k < PINCH; k++) { const p = this.grain(k).add(V(P.x, P.y, P.z)), a = rnd(this.t + k) * TAU, d = Math.sqrt(rnd(this.t * 3 + k)); this.falls.push({ p, v: -0.02 - 0.12 * rnd(k + this.t), k, hit, to: hit ? V(REST.x + Math.cos(a) * d * 0.0125, 0, REST.z + Math.sin(a) * d * 0.0125) : V(clamp(p.x + Math.cos(a) * d * 0.014, -0.2, 0.2), MAT + 0.0009, clamp(p.z + Math.sin(a) * d * 0.012, -0.11, 0.128)) }); }
  }
  /** Where the k-th flake sits in a pinch between finger and thumb. */
  grain(k) { const u = (k + 0.5) / PINCH, a = k * 2.39996, d = Math.sqrt(1 - (2 * u - 1) ** 2); return V(Math.cos(a) * d * 0.0052, (2 * u - 1) * 0.0044 - 0.003, Math.sin(a) * d * 0.0045); }

  // ── What each step does while you work
  work(dt) {
    const P = this.p, s = this.s, a = this.g.audio, st = this.step, sound = (f, v, every) => { if ((this.noise = (this.noise || 0) - dt) < 0) { this.noise = every; a.hit('steps', f + Math.random() * f * 0.5, 0.9, 0.06, v); } };
    if (st === 'water') { if (P.down && this.tipK > 0.82 && s.water < 1.15) { s.water += dt * 0.27; sound(700 + s.water * 700, 0.3, 0.05); if (s.water > 1.02) { const p = this.world(AX.clone().add(V(0.02, 0.32, 0))); this.g.parts.puff(p.x, p.y, p.z, (Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3, 0.004, 0.6, 0.4, 0, 3, 0); } this.pourTo(s.water); } }
    else if (st === 'grind') { const q = this.world(MILL).project(this.eye || this.g.camera), asp = (this.eye || this.g.camera).aspect, dx = ((this.mx || 0) - q.x) * asp, dy = (this.my || 0) - q.y; if (P.down && Math.hypot(dx, dy) < 0.5) { const an = Math.atan2(-dy, dx), d = this.lastA === null ? 0 : wrap(an - this.lastA); this.lastA = an; if (Math.abs(d) < 1.6 && this.lidK > 0.9) { this.turnA += d; s.turns += Math.abs(d) / TAU; if (d) sound(lerp(900, 2600, Math.min(1, s.turns / 10)), 0.35 * Math.max(0.25, 1 - s.turns / 14), 0.06); } } else this.lastA = null; }
    else if (st === 'draw') {
      // Pull to feed the coal. The flame only has to start it; left on too long it scorches the bowl. Water, packing and the flame all change how it draws.
      const going = P.down && s.amount > 0.02, hot = (this.touching = !!this.lp && this.lp.p.distanceTo(HEAD) < 0.036); this.draws = (this.draws || 0) + ((going ? 1 : 0) - (this.draws || 0)) * Math.min(1, dt * 5);
      this.glow = clamp(this.glow + dt * (going ? (hot ? 2.4 * this.draws : -0.05) : -0.6), 0, 1); if (hot && this.glow > 0.85) s.scorch += dt;
      if (going) {
        const loose = s.taps < 2, air = (s.water > 0.82 ? 0.8 : 1) * (s.taps > 4 ? 0.6 : loose ? 1.1 : 1), k = dt * 0.36 * this.glow * this.draws * air * (this.chamber > 0.9 ? 0.7 : 1); this.chamber = Math.min(1.25, this.chamber + k); s.amount = Math.max(0, s.amount - (k / this.S.hits) * ((hot && this.glow > 0.85 ? 1.4 : 1) + (loose ? 0.2 : 0))); s.char = Math.min(1, s.char + dt * 0.4 * this.glow); if (!(this.gurgle > this.t)) { this.gurgle = this.t + 1.35; a.bubble(); }
        if (this.glow > 0.3) { const p = this.world(HEAD); if (Math.random() < dt * 14) this.g.parts.puff(p.x, p.y + 0.004, p.z, (Math.random() - 0.5) * 0.05, 0.14, (Math.random() - 0.5) * 0.05, 0.007, 0.22, 1.1, 0, -0.03, 4); this.g.home.breathe(dt * 0.12, 'bong'); }
      }
      if (this.chamber > 0.02 && s.amount <= 0.02 && this.draws < 0.1) { s.smoke = this.chamber; this.next(); }
    } else if (st === 'lift') { if (this.held && this.where.p.distanceTo(JOINT) > 0.055) { this.held = null; a.hit('steps', 420, 1, 0.1, 0.6); this.next(); P.down = true; } }
    else if (st === 'clear') { this.suck += ((P.down ? 1 : 0) - this.suck) * Math.min(1, dt * 5); if (P.down) { const k = Math.min(this.chamber, dt * 0.78 * this.suck); this.chamber -= k; this.lungs += k; if (!(this.gurgle > this.t)) { this.gurgle = this.t + 0.9; a.inhale(); } if (this.chamber < 0.01) { s.cleared = Math.min(1, this.lungs / s.smoke); P.down = false; this.next(); } } }
    else if (st === 'hold') { s.held += dt; if (s.held > 7.5) this.next(); }
    else if (st === 'blow') { if (P.down && this.t - this.downT > 0.24 && this.lungs > 0) { if (!(this.gurgle > this.t)) { this.gurgle = this.t + 1.1; a.exhale(); } this.lungs = Math.max(0, this.lungs - dt * 0.34); this.puffs(dt * 60, 1); this.g.home.breathe(dt * 1.5, 'bong'); } if (this.lungs <= 0.02) this.next(); }
    if (st === 'lift' || (st === 'clear' && !P.down)) this.chamber = Math.max(0, this.chamber - dt * 0.07); // left standing, it goes stale
    if (st !== 'draw') this.draws = (this.draws || 0) * Math.exp(-dt * 6); this.push = Math.max(0, this.push - dt * 4.2);
  }
  /** Smoke out of your mouth, towards wherever the pointer is. */
  puffs(n, k) { this.owed = (this.owed || 0) + n; const C = this.eye || this.g.camera, d = this.aimAt(), o = C.position.clone().addScaledVector(d, 0.2).add(V(0, -0.075, 0)); while (this.owed > 1) { this.owed--; const s = (0.9 + Math.random() * 0.6) * k, j = () => (Math.random() - 0.5) * 0.34 * k; this.g.parts.puff(o.x, o.y, o.z, d.x * s + j(), d.y * s + j() + 0.05, d.z * s + j(), 0.055, 0.3, 2 + Math.random() * 1.5, 0, -0.1, 9); } }
  aimAt() { this.ray.setFromCamera({ x: this.mx || 0, y: this.my || 0 }, this.eye || this.g.camera); return this.ray.ray.direction.clone(); }
  ring() { const r = this.rings.find((q) => !q.visible) || this.rings[0], d = this.aimAt(), C = this.eye || this.g.camera; r.visible = true; r.t = 0; r.v = d.clone().multiplyScalar(0.62); r.position.copy(C.position).addScaledVector(d, 0.24).add(V(0, -0.05, 0)); r.lookAt(r.position.clone().add(d)); this.lungs = Math.max(0, this.lungs - 0.05); this.g.audio.hit('steps', 500, 1, 0.08, 0.5); }

  // ── Drawing it
  /** While you pull, the lighter sits on the bowl if you point at it, and follows the pointer clear of it if you don't. */
  flameAt() { return this.step === 'draw' ? (this.over(HEAD, 0.14) ? HEAD.clone().add(V(0.012, 0.009, 0.012)) : V(clamp(this.p.x, HEAD.x + 0.055, HEAD.x + 0.14), clamp(this.p.y, HEAD.y - 0.03, HEAD.y + 0.08), HEAD.z + 0.03)) : HEAD.clone().add(V(0.034, 0.03, 0.036)); }
  view(dt) {
    const st = this.step, W = { pick: [[-0.13, 0.37, 0.44], [-0.13, 0.13, -0.02]], done: [[-0.13, 0.37, 0.44], [-0.13, 0.13, -0.02]], water: [[-0.02, 0.43, 0.44], [-0.01, 0.14, -0.03]], grind: [[0.13, 0.25, 0.25], [0.13, 0.0, 0.03]], load: [[0.12, 0.2, 0.225], [0.12, 0.022, 0.052]], tamp: [[0.094, 0.165, 0.2], [0.09, 0.034, 0.08]], seat: [[0.05, 0.3, 0.36], [0.05, 0.06, 0.02]], light: [[0.03, 0.31, 0.3], [0.045, 0.1, 0.0]], draw: [[0.02, 0.36, 0.26], [0.036, 0.11, -0.004]], lift: [[0.02, 0.42, 0.24], [0.03, 0.1, 0.0]], clear: [[0, 0.41, 0.13], [0.004, 0.1, -0.022]], hold: [[0, 0.44, 0.2], [0.0, 0.4, -1]], blow: [[0, 0.44, 0.2], [0, 0.43, -1]] }[st] || [[0, 0.4, 0.44], [0, 0.12, 0]];
    const v = (this.cam ||= [V(...W[0]), V(...W[1])]), k = this.camK < 0.05 ? 1 : 1 - Math.exp(-(dt || 0) * 3.4); v[0].lerp(V(...W[0]), k); v[1].lerp(V(...W[1]), k); this.jolt = (this.jolt || 0) * Math.exp(-(dt || 0) * 7); const j = this.jolt; return [v[0].clone().add(V(0, -0.018 * j, 0.012 * j)), v[1].clone().add(V(0.02 * j * Math.sin(this.t * 40), -0.09 * j, 0))];
  }
  draw(dt) {
    const m = this.m, st = this.step, s = this.s, P = this.p, o = this.order.indexOf(st), after = (q) => st === 'done' || o > this.order.indexOf(q), ez = (r) => Math.min(1, dt * r);
    // Jug
    this.tipK += ((st === 'water' && P.down ? 1 : 0) - this.tipK) * ez(5); const k = sm(this.tipK), home = st === 'water' ? V(clamp(P.x, -0.2, -0.07) - 0.02, Math.max(MAT, Math.min(0.3, P.y) - 0.05), AX.z) : JUG; (this.jugP ||= JUG.clone()).lerp(home, ez(9)); m.jug.position.lerpVectors(this.jugP, LIP.clone().add(V(-0.113, 0.034, 0)), k); m.jug.rotation.z = -1.24 * k; const flow = st === 'water' && P.down && this.tipK > 0.82, top = AX.y + (this.wy || 0); m.stream.visible = flow; if (flow) { m.stream.position.set(LIP.x + 0.002, LIP.y + 0.03, LIP.z); m.stream.scale.set(1 + 0.12 * Math.sin(this.t * 31), LIP.y + 0.03 - top, 1); }
    // Grinder and what is in it
    this.lidK += ((st === 'grind' ? 1 : 0) - this.lidK) * ez(7); const off = 1 - sm(this.lidK), idle = st === 'pick' || !this.on || !after('water'); m.base.position.copy(MILL); m.lid.position.set(lerp(MILL.x, MILL.x + 0.005, idle ? 0 : off), idle ? MILL.y + 0.0112 : lerp(MILL.y + 0.0112, MAT, off) + Math.sin(clamp(this.lidK, 0, 1) * Math.PI) * 0.03, lerp(MILL.z, MILL.z - 0.06, idle ? 0 : off)); m.lid.rotation.y = -this.turnA;
    // Ground flower: what is left in the grinder, what is between your fingers, and what is on its way down
    const F = this.fluff, pt = (this.pt ||= V()); F.start(); if (this.on && st !== 'pick') {
      if (this.lidK < 0.7) { const left = clamp(1.12 - s.amount * 0.6, 0.3, 1), n = Math.round(250 * left); for (let i = 0; i < n; i++) { const a = i * 2.39996, d = Math.sqrt((i + 0.5) / n); F.put(pt.set(MILL.x + Math.cos(a) * d * 0.0212, MILL.y + 0.0058 + 0.0052 * left * (1 - d * d) + rnd(i + 11) * 0.0018, MILL.z + Math.sin(a) * d * 0.0212)); } }
      if (this.held === 'pinch') for (let i = 0; i < PINCH; i++) F.put(this.grain(i).add(V(P.x, P.y, P.z)), 1, 0);
      for (const f of this.falls) { f.v -= 1.9 * dt; f.p.y += f.v * dt; const near = 1 - Math.exp(-dt * 9); f.p.x = lerp(f.p.x, f.to.x, near); f.p.z = lerp(f.p.z, f.to.z, near); if (f.p.y < (f.hit ? REST.y + 0.022 + 0.015 * Math.min(1, this.shown) : f.to.y)) { f.done = true; if (!f.hit && this.spilt.length < 90) this.spilt.push(f.to); } else F.put(f.p, 1, this.t * 6 + f.k); } this.falls = this.falls.filter((f) => !f.done); for (const v of this.spilt) F.put(v, 0.95);
    } F.end(); { const late = this.falls.filter((f) => f.hit).length, want = Math.max(0, s.amount - (0.21 * late) / PINCH); if (want < this.shown || late < PINCH) this.shown += (want - this.shown) * ez(late ? 14 : 8); if (Math.abs(want - this.shown) < 0.004) this.shown = want; this.packed(); }
    // The bowl: on its stand, in your fingers, or seated in the stem
    const w = this.where, seated = ['light', 'draw'].includes(st) || (st === 'lift' && !this.held), to = seated ? { p: JOINT, q: SEAT } : this.held === 'slide' ? { p: st === 'lift' ? V(Math.max(P.x, JOINT.x), Math.max(P.y - 0.02, JOINT.y), P.z) : V(P.x, Math.max(MAT + 0.024, P.y - 0.03), P.z), q: SEAT.clone().slerp(new THREE.Quaternion(), st === 'lift' ? 0.2 : clamp(w.p.distanceTo(JOINT) / 0.13, 0, 1)) } : { p: REST, q: new THREE.Quaternion() }; w.p.lerp(to.p, ez(this.held === 'slide' ? 24 : 11)); w.q.slerp(to.q, ez(11)); this.slide.position.copy(w.p); this.slide.quaternion.copy(w.q);
    const hot = this.draws || 0; this.ember = (this.ember || 0) + (this.glow * (0.55 + 0.45 * hot) - (this.ember || 0)) * ez(6); this.bed.mesh.material.u.uHot.value = this.ember * (0.8 + 0.2 * Math.sin(this.t * 13) * Math.sin(this.t * 7.1)); this.bed.mesh.scale.y = 1 - 0.05 * sm(this.push);
    // Poker
    const pk = sm(this.push); if (st === 'tamp') { m.poke.position.copy(REST).add(V(0.0, 0.047 - 0.009 * pk, 0)); m.poke.rotation.set(0, 0, 1.32); } else { m.poke.position.copy(POKE); m.poke.rotation.set(0, 0.08, 0); }
    // Lighter
    const up = st === 'light' || st === 'draw', LP = (this.lp ||= { p: FIRE.clone(), q: E(1.571, 0.5, 0) }); LP.p.lerp(up ? this.flameAt() : FIRE, ez(9)); LP.q.slerp(up ? E(0.1, -0.5, st === 'draw' ? 0.95 : 0.35) : E(1.571, 0.5, 0), ez(9)); m.lighter.position.copy(LP.p); m.lighter.quaternion.copy(LP.q); const fl = up && this.lit; for (const [e, z] of [[m.flame, 1], [m.core, 1]]) { e.visible = !!fl; if (fl) { e.position.copy(LP.p); e.quaternion.copy(E(0, 0, 0)).slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), HEAD.clone().sub(LP.p).normalize()), 0.75 * hot); const f = 0.86 + 0.14 * Math.sin(this.t * 37) + 0.08 * Math.sin(this.t * 61); e.scale.set(1, f * z * (0.85 + 0.2 * hot), 1); } }
    // Smoke in the glass
    const d = this.chamber, clearing = st === 'clear', want = d > 0.01 ? clearing ? 0.312 : lerp((this.wy || 0) + 0.012, 0.312, Math.min(1, d * 1.45)) : 0; this.fogTo(Math.max(want, (this.fy || 0) - dt * 0.3)); this.spin += dt * (0.15 + hot * 0.7 + (clearing && P.down ? 2.6 : 0)); this.fog[0].offset.set(this.spin * 0.21, -this.spin * 0.34); this.fog[1].offset.set(-this.spin * 0.17, -this.spin * 0.52); m.fog0.material.opacity = clamp(d * 1.25, 0, 0.95); m.fog1.material.opacity = clamp(d * 1.2, 0, 0.9); m.fog0.visible = m.fog1.visible = d > 0.012;
    // Bubbles, only while you pull
    const B = this.fizz, M4 = (this.M4 ||= new THREE.Matrix4()); let n = 0; const go = Math.max(hot, clearing && P.down ? 0.5 : 0); if (go > 0.08 && s.water > 0.1) for (let i = 0; i < 40 * go; i++) { const u = (this.t * (0.9 + rnd(i) * 0.8) + rnd(i + 50)) % 1, y0 = STEM0.y - AX.y, y = lerp(y0, this.wy, u); if (y > this.wy) continue; const r = lerp(0.004, inner(y) * 0.75, u) * rnd(i + 90), a = rnd(i + 130) * TAU + this.t * 2, z = 0.5 + rnd(i + 170) * 1.1 + u * 0.5; M4.makeScale(z, z, z).setPosition(lerp(STEM0.x, AX.x, u) + Math.cos(a) * r, AX.y + y, lerp(STEM0.z, AX.z, u) + Math.sin(a) * r); B.setMatrixAt(n++, M4); } B.count = n; B.instanceMatrix.needsUpdate = true; if (m.water) m.water.visible = s.water > 0.01;
    this.drift(dt);
  }
  /** Rings go on floating after you have left the table. */
  drift(dt) { for (const r of this.rings) if (r.visible) { r.t += dt; r.v.multiplyScalar(Math.exp(-dt * 0.55)); r.position.addScaledVector(r.v, dt); r.position.y += dt * 0.02; r.scale.setScalar(1 + r.t * 1.7); r.rotateZ(dt * 0.6); const K = r.material.uniforms; K.uK.value = 0.62 * sm(r.t / 0.12) * (1 - sm((r.t - 0.6) / 2.6)); K.uT.value = r.t; K.uFat.value = r.t * 0.0016; if (r.t > 3.2) r.visible = false; } }
  update(dt) { super.update(dt); if (!this.on && this.rings) this.drift(dt); }

  hands(dt) {
    const G = this.g.sb.guns, vm = G.vm, st = this.step, P = this.p, m = this.m; G.fp = true; vm.position.copy(this.at); vm.quaternion.copy(this.root.quaternion); vm.scale.setScalar(0.84); let R = V(0.21, 0.02, 0.2), Lh = V(-0.21, 0.02, 0.2), gr = 'cup', gl = 'cup', tl = null, tr = null; const neck = () => { Lh = AX.clone().add(V(0.012, 0.188, -0.018)); gl = 'wrap'; tl = E(0.05, -0.35, 0.12); };
    if (st === 'water') { Lh = V(-0.058, 0.062, 0.012).applyQuaternion(m.jug.quaternion).add(m.jug.position); gl = 'wrap'; tl = E(-0.1, -0.55, 0.15 - 0.9 * sm(this.tipK)); }
    else if (st === 'grind') { const a = this.lastA ?? 0; R = MILL.clone().add(V(P.down ? Math.cos(a) * 0.012 : 0.008, 0.026, 0.014 + (P.down ? Math.sin(a) * 0.01 : 0))); gr = 'pinch'; Lh = MILL.clone().add(V(-0.03, 0.012, 0.018)); gl = 'pinch'; } else if (st === 'load') { R = V(P.x, P.y + (this.held ? 0.006 : 0.016), P.z); gr = 'pinch'; Lh = REST.clone().add(V(-0.024, 0.004, 0.012)); gl = 'pinch'; }
    else if (st === 'tamp') { R = V(0.082, 0, 0).applyQuaternion(m.poke.quaternion).add(m.poke.position); gr = 'pinch'; Lh = REST.clone().add(V(-0.02, 0.012, 0.008)); gl = 'pinch'; } else if (st === 'seat' || st === 'lift') { R = this.held ? V(0.034, 0.037, 0).applyQuaternion(this.slide.quaternion).add(this.slide.position) : V(P.x, P.y, P.z + 0.02); gr = 'pinch'; neck(); }
    else if (st === 'light' || st === 'draw') { R = V(-0.006, -0.03, -0.012).applyQuaternion(m.lighter.quaternion).add(m.lighter.position); gr = 'wrap'; tr = E(-0.15, 0.7, st === 'draw' ? 0.75 : 0.3); neck(); } else if (st === 'clear' || st === 'hold' || st === 'blow') neck();
    this.arm('R', R, gr, dt, tr); this.arm('L', Lh, gl, dt, tl);
  }
  tell() {
    const s = this.s, st = this.step, G = (v, lo, hi, max, words) => ({ v: clamp(v / max, 0, 1), lo: lo / max, hi: hi / max, say: v < lo ? words[0] : v > hi ? words[2] : words[1] });
    return { water: { text: 'Hold to pour. Stop when the end of the stem is under water.', g: G(s.water, 0.5, 0.82, 1.15, ['Too low', 'Just right', 'Too full']), next: s.water > 0.2 && 'That’s enough' }, grind: { text: 'Hold the lid and turn it in circles. Too little is chunky, too much is dust.', g: G(s.turns, 5, 9.5, 16, ['Chunky', 'Fluffy', 'Dust']), next: s.turns > 1.5 && 'Open it' },
      load: { text: 'Drag pinches from the grinder into the bowl.', g: G(s.amount, 0.7, 1.05, 1.25, ['Half empty', 'Level', 'Heaped']), next: s.amount > 0.3 && 'Loaded' }, tamp: { text: 'Click the bowl to press it down. Lightly, so air still gets through.', g: G(s.taps, 2, 4, 7, ['Loose', 'Packed', 'Blocked']), next: s.taps > 0 && 'Done' }, seat: { text: 'Pick the bowl up and set it in the end of the stem.', p: this.held ? 0.5 : 0 }, light: { text: 'Click to strike the lighter.', p: this.tries / 2 },
      draw: { text: s.amount <= 0.02 ? 'That’s all ash. Let go.' : this.glow < 0.75 ? 'Hold to pull, with the flame on the bowl until it glows.' : this.touching ? 'It’s glowing. Move the flame away and keep pulling.' : 'Keep pulling. Let go when the glass turns milky.', g: G(this.chamber, 0.62, 0.94, 1.25, ['Thin', 'Milky', 'Stale']) }, lift: { text: 'Drag the bowl out by its handle, and keep holding to clear the glass.', p: this.held ? 0.5 : 0 }, clear: { text: 'Hold to clear the glass in one breath, before it goes stale.', p: s.smoke ? this.lungs / s.smoke : 0 }, hold: { text: 'Hold it in. Click to let go.', g: G(s.held, 2, 5, 7.5, ['Not yet', 'Now', 'Too long']) }, blow: { text: this.coughs ? 'Easy. Hold to breathe out, once you can.' : 'Hold to breathe out where you point. Quick clicks blow rings.', p: s.smoke ? 1 - this.lungs / Math.max(0.01, s.smoke * s.cleared) : 1 } }[st];
  }
  /** Tidy, when nobody is using it: some water in it, the bowl on its stand. */
  fresh0() { this.idle = true; if (!this.where) this.fresh(); this.s.water ||= 0.6; this.step = 'pick'; this.chamber = this.lit = 0; this.held = null; this.p.down = false; this.pourTo(this.s.water, true); for (let k = 0; k < 40; k++) this.draw(0.05); }
}
