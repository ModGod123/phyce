import * as THREE from 'three';
import { ROOM, BETWEEN, DOOR, SPOT } from './places.js';
import { Geo, L } from '../core/geo.js';
import { looseMaterial } from '../core/materials.js';
import { groundAt } from '../play/combat.js';


export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = 'Mirrow', H = 'The Host', J = 'Juno', YOU = 'You, in the other coat';
export const door = { x: DOOR.x, z: DOOR.z, y: 2.6 }, IN = (s) => s.home.at === 'room', far = (g, p) => Math.hypot(g.focus.x - p.x, g.focus.z - p.z);
export const go = (at, run) => ({ at, run });
/** Sitting on the couch, which most of the indoor scenes wait for. */
export const couch = async (s, text = 'Sit on the couch', ticks) => { s.goal(text, { x: ROOM.x + SPOT.couch[0], z: ROOM.z + SPOT.couch[2], y: ROOM.y + 1.1 }, ticks); await s.until(() => s.home.seat); s.goal(null); };
export const gone = (s) => { for (const f of s.home.figures) { f.keep = f.scripted = false; f.life = 0; } for (const e of s.home.eyes) { e.keep = false; e.life = Math.min(e.life, 0.5); } };
export const walls = (s, n, life = 60) => { for (let k = 0; k < n; k++) { const a = Math.random() - 0.5, y = ROOM.y + 0.5 + Math.random() * 2, side = k % 3, w = ROOM.w / 2 - 0.02, d = ROOM.d / 2 - 0.02; s.home.eye(side ? V(ROOM.x + (side > 1 ? w : -w), y, ROOM.z + a * 5) : V(ROOM.x + a * 6.6, y, ROOM.z + d), 0.05 + Math.random() * 0.15, { life }); } };
/** Everyone in one fight, with the count on screen. */
export const clear = async (s, list, text, at) => { s.goal(() => `${text}: ${s.left(list)} left`, { get x() { const p = list.find((q) => q.hp > 0 && !q.gone); return p ? p.pos.x : at.x; }, get z() { const p = list.find((q) => q.hp > 0 && !q.gone); return p ? p.pos.z : at.z; }, y: 2.4 }); await s.until(() => !s.left(list)); };


/** Glowing things a boss throws. They fly straight, so keep moving. */
export const barrage = (s) => {
  const g = s.g, shots = []; return {
    fire(from, { n = 1, speed = 11, r = 0.24, spread = 0.16, dmg = 11, lead = 0 } = {}) { const v0 = g.walker.vel, t = V(g.focus.x + v0.x * lead, g.focus.y + 1.2, g.focus.z + v0.z * lead); for (let k = 0; k < n; k++) { const v = t.clone().sub(from).normalize(), a = (k - (n - 1) / 2) * spread, c = Math.cos(a), q = Math.sin(a); shots.push({ v: V(v.x * c - v.z * q, v.y, v.x * q + v.z * c).multiplyScalar(speed), dmg, e: s.home.eye(from, r, { life: 6 }) }); } g.audio.whoosh(); },
    step(dt) { for (const o of [...shots]) { o.e.pos.addScaledVector(o.v, dt); const f = g.focus, y = o.e.pos.y - f.y, R = o.e.r + 0.32; if (Math.hypot(o.e.pos.x - f.x, o.e.pos.z - f.z) < R && y > -o.e.r && y < 1.8 + o.e.r) { g.sb.hurt(o.dmg, o.e.pos); o.e.life = 0; } if (o.e.life <= 0 || o.e.pos.y < f.y - 6) { o.e.life = 0; shots.splice(shots.indexOf(o), 1); } } },
    end() { for (const o of shots) o.e.life = 0; shots.length = 0; },
  };
};
/** A solid thing the story puts in the world and takes away again. */
export const prop = (s, G, x, y, z) => { const m = new THREE.Mesh(G.build ? G.build() : G, looseMaterial()); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.g.scene.add(m); s.props.push(m); return m; };
/** A prop you can stand on or hide behind. It is w by h by d, with its top at y when h is thin, or its base there when it is tall. */
export const slab = (s, G, x, y, z, w, h, d, yaw = 0) => { const m = prop(s, G, x, y, z), { R, world } = s.g.phys, up = h > 1 ? h / 2 : -h / 2; m.rotation.y = yaw; m.solid = world.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y + up, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })); return m; };
/** A hoop of light, facing along z. */
export const hoop = (r, color, t = 0.12, n = 40) => { const G = new Geo(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; G.set({ color, glow: 1.3 }).tube([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], t, t, 7, false); } return G; };
/** Something to shoot at that isn't an eyeball: the body it belongs to is drawn by something else. */
export const mark = (s, pos, r, hp) => { const e = s.home.eye(pos, r, { keep: true, hide: true, hp }); e.max = hp; return e; };
export { ROOM, BETWEEN, DOOR, SPOT, THREE, Geo, L, groundAt };
