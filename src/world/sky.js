import * as THREE from 'three';
import { COMMON } from '../core/glsl.js';
import { U } from '../core/materials.js';

export const WEATHERS = {
  clear: { name: 'Clear', clouds: 0.15, fog: 0.05, rain: 0 }, cloudy: { name: 'Cloudy', clouds: 0.62, fog: 0.12, rain: 0 }, overcast: { name: 'Overcast', clouds: 0.95, fog: 0.22, rain: 0 },
  fog: { name: 'Fog', clouds: 0.7, fog: 0.85, rain: 0 }, rain: { name: 'Rain', clouds: 0.92, fog: 0.3, rain: 0.6 }, storm: { name: 'Downpour', clouds: 1, fog: 0.45, rain: 1 },
};
export const SKIES = {
  natural: { name: 'Natural', tint: '#ffffff', k: 0 }, amber: { name: 'Amber haze', tint: '#ffb46a', k: 0.55 }, violet: { name: 'Violet dusk', tint: '#a26bff', k: 0.55 }, mint: { name: 'Mint', tint: '#5fffc0', k: 0.5 }, rose: { name: 'Rose', tint: '#ff7aa8', k: 0.5 }, void: { name: 'Black sun', tint: '#1c2230', k: 0.88 },
};
export const envDefaults = () => ({ hour: 17.6, dayLength: 24, flow: true, sunAngle: 0, sunHeight: 0, weather: 'cloudy', clouds: 0.45, fog: 0.12, rain: 0, brightness: 1, ambient: 1, sky: 'natural', stars: 1 });

const HEMI = /* glsl */`
vec2 skyUv(vec3 d){ d.y = max(d.y, 0.); vec2 p = d.xz / (abs(d.x) + abs(d.z) + d.y); return vec2(p.x + p.y, p.x - p.y) * .5 + .5; }
vec3 skyDir(vec2 u){ vec2 e = u * 2. - 1., t = vec2(e.x + e.y, e.x - e.y) * .5; return normalize(vec3(t.x, 1. - abs(t.x) - abs(t.y), t.y)); }`;
// The sky is painted into a map of the upper hemisphere a few tiles at a time, so real scattering and solid clouds cost almost nothing per frame.
const PAINT = /* glsl */`
varying vec2 vUv; uniform vec3 uSun; uniform float uNight, uClouds, uTime, uSunUp, uHaze, uOver, uAtmo, uVol;
${COMMON}${HEMI}
const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6);
vec2 slab(vec3 o, vec3 d, float r){ float b = dot(o, d), q = b * b - dot(o, o) + r * r; if (q < 0.) return vec2(-1.); q = sqrt(q); return vec2(-b - q, -b + q); }
// Rayleigh and Mie scattering along the view ray, with the sunlight reddened on its way in.
vec3 air(vec3 d){ vec3 o = vec3(0., 6360.2e3, 0.); float L = slab(o, d, 6420e3).y, st = L / 16., mu = dot(d, uSun), bm = 2.1e-5 * (.55 + uHaze * 3.), g = .78; vec2 od = vec2(0.); vec3 R = vec3(0.), M = vec3(0.);
  for (int i = 0; i < 16; i++) { vec3 p = o + d * st * (float(i) + .5); float h = length(p) - 6360e3; vec2 e = exp(-h / vec2(7994., 1200.)) * st; od += e; float Ls = slab(p, uSun, 6420e3).y / 6.; vec2 os = vec2(0.); bool lit = true; for (int k = 0; k < 6; k++) { float hs = length(p + uSun * Ls * (float(k) + .5)) - 6360e3; if (hs < 0.) { lit = false; break; } os += exp(-hs / vec2(7994., 1200.)) * Ls; } if (!lit) continue; vec3 T = exp(-(BR * (od.x + os.x) + bm * 1.1 * (od.y + os.y))); R += T * e.x; M += T * e.y; }
  float pr = .0597 * (1. + mu * mu), pm = .1194 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5)); return (R * BR * pr + M * bm * pm * .8) * 15. + R * BR * .30; }
vec3 plain(vec3 d, float y, float mu, float low, float day){ vec3 zen = mix(vec3(.10, .26, .62), vec3(.10, .13, .34), low), hor = mix(vec3(.55, .70, .88), vec3(.98, .52, .26), low * .9); float side = pow(clamp(mu * .5 + .5, 0., 1.), 2.); hor = mix(hor, mix(vec3(.34, .30, .46), vec3(1.3, .58, .22), side), low); return mix(hor, zen, pow(y, .42)) * day * 1.05; }
float f3(vec3 p){ return vnoise(p) * .52 + vnoise(p * 2.3 + 7.) * .27 + vnoise(p * 5.1 + 3.) * .14 + vnoise(p * 11. + 1.) * .07; }
float puffAt(vec3 p){ float h = (p.y - 1500.) / 1900.; if (h < 0. || h > 1.) return 0.; vec3 w = p * .00042 + vec3(uTime * .0035, 0., uTime * .0012); float n = f3(w), cov = mix(.68, .30, uClouds), shape = smoothstep(0., .18, h) * smoothstep(1., .45, h); return clamp((n - cov) * 3.4, 0., 1.) * shape; }
void main(){
  vec3 d = skyDir(vUv); float y = max(d.y, 0.), mu = dot(d, uSun), low = smoothstep(.42, -.02, uSunUp), day = smoothstep(-.16, .12, uSunUp), side = pow(clamp(mu * .5 + .5, 0., 1.), 2.), clear = 1. - uOver;
  vec3 c = uAtmo > .5 ? air(normalize(vec3(d.x, y + .006, d.z))) : plain(d, y, mu, low, day); c = mix(vec3(lum(c)) * vec3(.92, .97, 1.02), c, 1. - uOver * .85);
  vec3 nightC = mix(vec3(.030, .032, .048), vec3(.006, .010, .024), pow(y, .5)); c += nightC * (1. - day); c += vec3(.10, .055, .025) * exp(-y * 9.) * uNight * .55; // city glow on the horizon
  vec3 sunC = mix(vec3(1., .95, .86), vec3(1., .42, .12), low); if (uAtmo < .5) c += sunC * (pow(max(mu, 0.), 6.) * .18 + pow(max(mu, 0.), 90.) * .55) * day * (.25 + .75 * clear); else c += sunC * pow(max(mu, 0.), 300.) * .9 * day * clear;
  float al = 0.;
  if (uClouds > .01 && d.y > .012) {
    if (uVol > .5) { float a = 1500. / (d.y + .035), b = 3400. / (d.y + .035), n = uVol > 2.5 ? 40. : uVol > 1.5 ? 26. : 16., st = (b - a) / n, T = 1.; vec3 sc = vec3(0.); float hg = mix(.55 + .6 * pow(max(mu, 0.), 3.), 1. + 3.2 * pow(max(mu, 0.), 18.), .5); vec3 amb = (uAtmo > .5 ? air(vec3(0., 1., 0.)) * 1.5 + vec3(.10, .11, .13) * day : vec3(.42, .5, .62) * day) * mix(1., .75, uOver) + nightC * 1.8 + vec3(.05, .032, .02) * uNight;
      float j = hash21(vUv * 1024.); for (float i = 0.; i < 40.; i++) { if (i >= n || T < .03) break; vec3 p = d * (a + st * (i + j)); float q = puffAt(p); if (q > .01) { float sh = 0.; vec3 L = normalize(vec3(uSun.x, max(uSun.y, .08), uSun.z)); for (float k = 1.; k < 5.; k++) sh += puffAt(p + L * k * k * 55.) * k; float li = exp(-sh * .55) * (1. - exp(-q * 5.)) * 1.4; vec3 e = sunC * (uAtmo > .5 ? mix(vec3(1.), vec3(1., .62, .36), low) : vec3(1.)) * li * hg * 2.3 * day * mix(1., .12, uOver) + amb * (.55 + .45 * (p.y - 1500.) / 1900.); float ex = exp(-q * st * .0042); sc += T * e * (1. - ex); T *= ex; } } al = (1. - T) * smoothstep(.012, .15, d.y); c = mix(c, sc / max(1. - T, 1e-3), al); }
    else { vec2 p = d.xz / (d.y + .09) * 1.35 + uTime * .006; float n = fbm2(p + fbm2(p * 1.7 + 3.) * .55), cov = mix(.72, .22, uClouds), a = smoothstep(cov, cov + .26, n), s = fbm2(p + uSun.xz * .16 + fbm2(p * 1.7 + 3.) * .55), shade = clamp((n - s) * 2.6 + .55, 0., 1.);
      vec3 lit = mix(vec3(.48, .53, .60), vec3(1.05, 1.03, 1.), shade) * mix(1., .45, uOver); lit = mix(lit, mix(vec3(.30, .24, .34), vec3(1.35, .62, .30), shade * (.35 + .65 * side)), low) * day; lit += (nightC * 2.2 + vec3(.07, .045, .03) * exp(-y * 3.)) * (1. - day); lit += sunC * pow(max(mu, 0.), 14.) * (1. - a) * day * .7; al = a * smoothstep(.005, .14, d.y) * .94; c = mix(c, lit, al); }
  }
  gl_FragColor = vec4(max(c, 0.), al);
}`;
// What you see: the painted map plus the things that must stay sharp, the sun's disc, the moon and the stars.
const SKY = /* glsl */`
varying vec3 vDir; uniform sampler2D tA, tB; uniform float uFade; uniform vec3 uSun, uMoon, uTint, uDisc; uniform float uNight, uTime, uTintK, uStars, uSunUp, uOver;
${COMMON}${HEMI}
void main(){
  vec3 d = normalize(vDir); vec2 u = skyUv(d); vec4 s = mix(texture2D(tA, u), texture2D(tB, u), uFade); vec3 c = s.rgb; float open = (1. - s.a) * (1. - uOver), mu = dot(d, uSun);
  c += uDisc * smoothstep(.99955, .99972, mu) * (.6 + .4 * smoothstep(.99955, .99999, mu)) * 70. * open * step(-.03, uSunUp) * step(-.02, d.y);
  if (uNight > .01 && d.y > 0.) { vec3 q = d * 210., id = floor(q); float h = hash31(id), st = smoothstep(.9972, 1., h) * smoothstep(.55, .1, length(fract(q) - .5)); c += st * (.5 + .5 * sin(uTime * 2. + h * 900.)) * uNight * 2.2 * open * uStars * smoothstep(0., .25, d.y); float mm = dot(d, uMoon); c += (vec3(.85, .9, 1.) * smoothstep(.99955, .9997, mm) * (1.4 + .5 * vnoise(d * 90.)) * 2.2 + vec3(.25, .3, .42) * pow(max(mm, 0.), 220.) * .25) * open * uNight; }
  if (uTintK > 0.) c = mix(c, lum(c) * uTint * 1.6 + uTint * .02, uTintK);
  gl_FragColor = vec4(max(c, 0.), 0.);
}`;
export const SKY_LOOKUP = HEMI;
const TILES = 4;

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.u = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uTint: { value: new THREE.Color() }, uDisc: { value: new THREE.Color(1, 1, 1) }, uTintK: { value: 0 }, uNight: U.uNight, uClouds: { value: 0.3 }, uTime: U.uTime, uStars: { value: 1 }, uSunUp: { value: 1 }, uHaze: { value: 0 }, uOver: { value: 0 }, uAtmo: { value: 1 }, uVol: { value: 2 }, tA: { value: null }, tB: { value: null }, uFade: { value: 1 } }; this.opt = { golden: true };
    const rt = () => new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.maps = [rt(), rt(), rt()]; this.tile = 0; const q = (this.pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: PAINT, depthTest: false, depthWrite: false }))); q.frustumCulled = false; this.ps = new THREE.Scene(); this.ps.add(q); this.pc = new THREE.Camera();
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true, fragmentShader: SKY, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }' });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = 100; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; scene.add(this.sun, this.sun.target); this.setShadow(2048, 90);
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); const d2 = new THREE.Mesh(this.dome.geometry, mat); d2.frustumCulled = false; this.envScene.add(d2);
    this.floor = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 6.4, 24, 1, false), new THREE.MeshBasicMaterial({ color: '#333', side: THREE.DoubleSide })); this.floor.position.y = -3.35; this.envScene.add(this.floor); // stands in for street and buildings in reflections
    this.envT = 9; this.cur = {}; this.wet = 0;
  }
  /** Paints one tile of the next sky map, or all of it at once; finished maps fade in one after another. */
  paint(all) {
    const r = this.r, n = TILES * TILES, old = r.getRenderTarget(), auto = r.autoClear, S = 1024 / TILES; r.autoClear = false; for (let k = 0; k < (all ? n : 1); k++) { if (all) this.tile = k; const t = this.maps[2], x = (this.tile % TILES) * S, y = Math.floor(this.tile / TILES) * S; t.scissorTest = !all; t.scissor.set(x, y, S, S); r.setRenderTarget(t); r.render(this.ps, this.pc); if (all) break; this.tile++; } r.setRenderTarget(old); r.autoClear = auto;
    if (all || this.tile >= n) { this.tile = 0; this.maps.unshift(this.maps.pop()); this.u.tB.value = this.maps[0].texture; this.u.tA.value = (all ? this.maps[0] : this.maps[1]).texture; } this.u.uFade.value = all ? 1 : this.tile / n;
  }
  setShadow(size, range) { const s = this.sun.shadow; s.mapSize.set(size, size); s.map?.dispose(); s.map = null; this.range = range; s.radius = 619 / (2 * range) * 0.045; Object.assign(s.camera, { left: -range, right: range, top: range, bottom: -range, near: 1, far: 620 }); s.camera.updateProjectionMatrix(); }
  update(dt, E, focus) {
    const a = ((E.hour - 6) / 12) * Math.PI, el = Math.sin(a) * 1.02 + E.sunHeight * 0.7, az = a + E.sunAngle * Math.PI / 180, S = this.u.uSun.value; S.set(Math.cos(az) * Math.cos(el), Math.sin(el), 0.42 * Math.cos(el)).normalize(); const up = S.y;
    this.u.uMoon.value.set(-S.x, Math.max(0.35, -S.y), -S.z).normalize(); this.u.uSunUp.value = up; const night = THREE.MathUtils.smoothstep(-up, -0.1, 0.12); U.uNight.value = night;
    const k = 1 - Math.exp(-dt * 1.2), c = this.cur; for (const q of ['clouds', 'fog', 'rain']) c[q] = c[q] === undefined ? E[q] : c[q] + (E[q] - c[q]) * k; this.wet += (Math.min(1, c.rain * 1.7) - this.wet) * (1 - Math.exp(-dt * (c.rain > 0.05 ? 0.35 : 0.06))); if (this.first === undefined) { this.wet = Math.min(1, c.rain * 1.7); this.first = 1; }
    U.uRain.value = c.rain; U.uWet.value = this.wet; U.uWind.value = 0.25 + c.rain * 0.7 + c.clouds * 0.2; const over = THREE.MathUtils.smoothstep(c.clouds, 0.55, 1); this.u.uClouds.value = c.clouds; this.u.uOver.value = over; this.u.uHaze.value = c.fog;
    const sk = E.mix || SKIES[E.sky] || SKIES.natural; this.u.uTint.value.set(sk.tint); this.u.uTintK.value = sk.k; this.u.uStars.value = E.stars;
    const low = 1 - THREE.MathUtils.smoothstep(up, 0, 0.42), day = THREE.MathUtils.smoothstep(up, -0.02, 0.14), L = this.sun, col = (this._c ||= new THREE.Color()), t = (this._t ||= new THREE.Color());
    if (day > 0.001) { // Sunlight loses its blue, then its green, the longer its path through the air: that is the golden hour.
      const O = this.opt; if (O.golden && this.u.uAtmo.value > 0.5) { const deg = Math.asin(Math.min(1, Math.max(0, up))) * 57.3, m = 1 / (Math.max(0, up) + 0.15 * Math.pow(deg + 3.885, -1.253)), k2 = (q) => Math.pow(Math.exp(-(q + 0.03 + c.fog * 0.12) * (m - 1)), 0.8); col.setRGB(k2(0.046), k2(0.105) * 0.965, k2(0.235) * 0.89); const mx = Math.max(col.r, 1e-3); this.dim = 0.45 + 0.55 * mx; col.multiplyScalar(1 / mx); } else { this.dim = 1; col.set('#fff3e2'); if (O.golden) col.lerp(t.set('#ff8a3d'), low * 0.85); } L.color.copy(col); this.u.uDisc.value.copy(col); L.intensity = 4.4 * this.dim * day * (1 - over * 0.93) * (1 - c.fog * 0.45); } else { L.color.set('#9db8ff'); L.intensity = 0.16 * night * (1 - over * 0.8); }
    U.uSunDir.value.copy(day > 0.001 ? S : this.u.uMoon.value); if (sk.k) L.color.lerp(t.set(sk.tint), sk.k * 0.7); const D = day > 0.001 ? S : this.u.uMoon.value; this.dir = D; U.uSunCol.value.copy(L.color).multiplyScalar(L.intensity);
    // Snap the shadow box to whole texels so shadow edges don't crawl as you move.
    const T = (this.range * 2) / L.shadow.mapSize.x, m = (this._m ||= new THREE.Matrix4()).lookAt(D, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(), f = focus.clone().applyMatrix4(inv); f.x = Math.round(f.x / T) * T; f.y = Math.round(f.y / T) * T; f.applyMatrix4(m); L.target.position.copy(f); L.position.copy(f).addScaledVector(D, 300);
    const lampOn = THREE.MathUtils.smoothstep(night + over * 0.25 + c.fog * 0.1, 0.35, 0.8); U.uLamp.value.setRGB(1.0, 0.70, 0.42).multiplyScalar(lampOn * 1.0); this.night = night; this.over = over; this.low = low; this.day = day;
    const jump = `${this.u.uAtmo.value}${this.u.uVol.value}`, hop = this.lastH === undefined || Math.abs(E.hour - this.lastH) > 0.15 || jump !== this.lastJ || Math.abs(c.clouds - (this.lastC ?? 9)) > 0.12; if (hop) { this.lastC = c.clouds; this.lastJ = jump; this.envKey = null; } this.lastH = E.hour; this.paint(hop);
    this.scene.environmentIntensity = (0.95 + over * 0.3 + this.low * day * 0.5 + this.low ** 3 * day * 2.2) * E.ambient * (1 + night * 0.9); this.envT += dt; const key = `${E.hour.toFixed(1)}|${E.sky}|${c.clouds.toFixed(1)}|${E.sunAngle}|${E.sunHeight}`; if (key !== this.envKey && this.envT > 0.7) { this.envKey = key; this.envT = 0; this.bake(); }
  }
  bake() { const g = 0.05 + 0.20 * this.day * (1 - this.over * 0.4); this.floor.material.color.setRGB(g, g * 0.97, g * 0.93).lerp(new THREE.Color(0.05, 0.035, 0.022), this.night * 0.8); const old = this.env; this.env = this.pm.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.env.texture; old?.dispose(); }
}

/** Falling rain, tyre smoke and steam, drawn as GPU sprites around the camera. */
export class Particles {
  constructor(scene) {
    const n = 7000, g = new THREE.BufferGeometry(), p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.rainU = { uTime: U.uTime, uAmt: { value: 0 }, uC: { value: new THREE.Vector3() }, uLit: { value: 0.5 }, uSlow: { value: 1 }, uT: { value: 0 } };
    const alpha = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.rainU, transparent: true, depthWrite: false, ...alpha, vertexShader: 'attribute float aEnd; uniform float uT, uAmt; uniform vec3 uC; varying float vA; void main(){ vec3 b = vec3(34., 22., 34.); vec3 p = position * b; p.y -= uT * (19. + 5. * fract(position.x * 91.)); p.x += uT * 1.5; vec3 o = uC - b * .5; p = mod(p - o, b) + o; p += vec3(-.045, .62, 0.) * aEnd; vA = step(fract(position.z * 57.), uAmt) * (.12 + .25 * (1. - aEnd)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float vA; uniform float uLit; void main(){ if (vA < .01) discard; gl_FragColor = vec4(vec3(.72, .8, .9) * uLit, vA); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 120; scene.add(this.rain);
    const m = (this.max = 1500), pg = new THREE.BufferGeometry(); this.pp = new Float32Array(m * 3); this.pd = new Float32Array(m * 4); pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('aD', new THREE.BufferAttribute(this.pd, 4)); this.puffs = Array.from({ length: m }, () => ({ life: 0, v: new THREE.Vector3() })); this.next = 0;
    this.amount = 1; this.smoke = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uLit: this.rainU.uLit, uH: { value: 900 }, uQ: { value: 2 }, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uTime: U.uTime, viewM: { value: new THREE.Matrix4() } }, transparent: true, depthWrite: false, ...alpha, vertexShader: 'attribute vec4 aD; varying vec2 vD; uniform float uH; void main(){ vec4 v = viewMatrix * vec4(position, 1.); vD = aD.yz; gl_Position = projectionMatrix * v; gl_PointSize = aD.x > 0. ? min(aD.x * uH / max(-v.z, .3), 420.) : 0.; }', fragmentShader: `varying vec2 vD; uniform float uLit, uQ, uTime; uniform vec3 uSunDir, uSunCol; uniform mat4 viewM; ${COMMON}
void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2., ht = floor(vD.y) / 10., sd = fract(vD.y), n = .5; vec2 p = q * 3. + sd * 40.; if (uQ > .5) n = fbm2(p + (uQ > 2.5 ? .35 * vec2(fbm2(p + uTime * .25), fbm2(p + 9. - uTime * .2)) : vec2(0.))); float a = smoothstep(1., .1, r + n * .5 - .1) * vD.x; if (a < .004) discard;
  vec3 c = ht > 1.25 ? vec3(.3, .008, .006) * (.25 + uLit) : ht > 1.05 ? vec3(.045, .042, .04) : ht > .5 ? mix(vec3(9., 2.1, .25), vec3(14., 8., 2.6), clamp(n * 1.6 - r * .5, 0., 1.)) : vec3(.82, .84, .86) * uLit;
  if (uQ > 1.5 && (ht < .5 || ht > 1.05)) { vec3 nr = normalize(vec3(q.x * 2., -q.y * 2., sqrt(max(1. - r * r, 0.)) + .25) + vec3(fbm2(p + .15) - n, fbm2(p + vec2(0., .15)) - n, 0.) * 5.), L = normalize((viewM * vec4(uSunDir, 0.)).xyz); c *= .55 + .55 * n; c += (ht > .5 ? .03 : .16) * uSunCol * (max(dot(nr, L) * .5 + .4, 0.) + pow(max(-L.z, 0.), 3.) * (1. - a) * 1.2); }
  gl_FragColor = vec4(c, a); }` })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 121; scene.add(this.smoke); this.steam = 0;
  }
  /** heat: 0 pale smoke, 1 fire and sparks, 1.1 black smoke. fall: how fast it drops. grow: how much it swells. */
  puff(x, y, z, vx, vy, vz, size, a, life, heat = 0, fall = 0, grow = 3.4) { if (this.amount < 1 && Math.random() > this.amount) return; const i = this.next++ % this.max, p = this.puffs[i]; p.life = p.full = life; p.a = a; p.size = size; p.v.set(vx, vy, vz); this.pp.set([x, y, z], i * 3); p.fall = fall; p.grow = grow; this.pd[i * 4 + 2] = Math.floor(heat * 10 + 0.5) + Math.random() * 0.99; }
  update(dt, cam, rain, sky, sheltered, height) {
    this.rainU.uT.value += dt; this.rainU.uAmt.value = sheltered ? 0 : rain; this.rain.visible = rain > 0.01 && !sheltered; this.rainU.uC.value.copy(cam.position); this.rainU.uLit.value = 0.10 + 0.75 * sky.day * (1 - sky.over * 0.35); this.smoke.material.uniforms.uH.value = height; this.smoke.material.uniforms.viewM.value.copy(cam.matrixWorldInverse); this.rain.geometry.setDrawRange(0, Math.floor(7000 * Math.min(1, 0.2 + this.amount * 0.8)) * 2);
    this.steam -= dt; if (this.steam < 0) { this.steam = 0.22; const x = 50 + 100 * Math.round((cam.position.x - 50) / 100) + (Math.random() < 0.5 ? 1.9 : -1.9), z = Math.round(cam.position.z / 34) * 34 + 4; this.puff(x, 0.1, z, 0.15 - Math.random() * 0.3, 0.9 + Math.random() * 0.4, 0.1, 0.4, 0.06, 3.0); }
    for (let i = 0; i < this.max; i++) { const p = this.puffs[i], o = i * 4; if (p.life <= 0) { this.pd[o] = 0; continue; } p.life -= dt; const k = 1 - p.life / p.full; for (let q = 0; q < 3; q++) this.pp[i * 3 + q] += p.v.getComponent(q) * dt; p.v.multiplyScalar(Math.exp(-dt * 0.8)); p.v.y -= p.fall * dt; if (p.fall > 0 && this.pp[i * 3 + 1] < 0.03) { this.pp[i * 3 + 1] = 0.03; p.v.y *= -0.3; } this.pd[o] = p.life > 0 ? p.size * (1 + k * p.grow) : 0; this.pd[o + 1] = p.a * Math.sin(Math.min(1, k * 1.02) * Math.PI); }
    const g = this.smoke.geometry.attributes; g.position.needsUpdate = g.aD.needsUpdate = true;
  }
}
