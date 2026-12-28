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

const SKY = /* glsl */`
varying vec3 vDir; uniform vec3 uSun, uMoon, uTint; uniform float uNight, uClouds, uTime, uTintK, uStars, uSunUp, uHaze, uOver;
${COMMON}
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.), mu = dot(d, uSun), low = smoothstep(.42, -.02, uSunUp), day = smoothstep(-.16, .12, uSunUp);
  vec3 zen = mix(vec3(.10, .26, .62), vec3(.10, .13, .34), low), hor = mix(vec3(.55, .70, .88), vec3(.98, .52, .26), low * .9);
  float side = pow(clamp(mu * .5 + .5, 0., 1.), 2.); hor = mix(hor, mix(vec3(.34, .30, .46), vec3(1.3, .58, .22), side), low);
  vec3 c = mix(hor, zen, pow(y, .42)) * day * 1.05; c = mix(vec3(lum(c)) * vec3(.92, .97, 1.02), c, 1. - uOver * .85);
  vec3 nightC = mix(vec3(.030, .032, .048), vec3(.006, .010, .024), pow(y, .5)); c += nightC * (1. - day); c += vec3(.10, .055, .025) * exp(-y * 9.) * uNight * .55; // city glow on the horizon
  float clear = 1. - uOver; vec3 sunC = mix(vec3(1., .95, .86), vec3(1., .42, .12), low);
  c += sunC * (pow(max(mu, 0.), 6.) * .18 + pow(max(mu, 0.), 90.) * .55) * day * (.25 + .75 * clear); c += sunC * smoothstep(.99955, .9998, mu) * 60. * clear * step(-.03, uSunUp);
  if (uNight > .01 && d.y > 0.) { vec3 q = d * 210.; vec3 id = floor(q); float h = hash31(id); float st = smoothstep(.9972, 1., h) * smoothstep(.55, .1, length(fract(q) - .5)); c += st * (.5 + .5 * sin(uTime * 2. + h * 900.)) * uNight * 2.2 * clear * uStars * smoothstep(0., .25, d.y);
    float mm = dot(d, uMoon); vec3 mc = vec3(.85, .9, 1.) * smoothstep(.99955, .9997, mm) * (1.4 + .5 * vnoise(d * 90.)); c += (mc * 2.2 + vec3(.25, .3, .42) * pow(max(mm, 0.), 220.) * .25) * clear * uNight; }
  if (d.y > .005 && uClouds > .01) {
    vec2 p = d.xz / (d.y + .09) * 1.35 + uTime * .006; float n = fbm2(p + fbm2(p * 1.7 + 3.) * .55), cov = mix(.72, .22, uClouds); float a = smoothstep(cov, cov + .26, n);
    float s = fbm2(p + uSun.xz * .16 + 1.3 * 0. + fbm2(p * 1.7 + 3.) * .55), shade = clamp((n - s) * 2.6 + .55, 0., 1.);
    vec3 lit = mix(vec3(.48, .53, .60), vec3(1.05, 1.03, 1.), shade) * mix(1., .45, uOver); lit = mix(lit, mix(vec3(.30, .24, .34), vec3(1.35, .62, .30), shade * (.35 + .65 * side)), low) * day; lit += (nightC * 2.2 + vec3(.07, .045, .03) * exp(-y * 3.)) * (1. - day);
    lit += sunC * pow(max(mu, 0.), 14.) * (1. - a) * day * .7; c = mix(c, lit, a * smoothstep(.005, .14, d.y) * .94);
  }
  if (uTintK > 0.) c = mix(c, lum(c) * uTint * 1.6 + uTint * .02, uTintK);
  gl_FragColor = vec4(max(c, 0.), 0.);
}`;

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.u = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uTint: { value: new THREE.Color() }, uTintK: { value: 0 }, uNight: U.uNight, uClouds: { value: 0.3 }, uTime: U.uTime, uStars: { value: 1 }, uSunUp: { value: 1 }, uHaze: { value: 0 }, uOver: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true, fragmentShader: SKY, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }' });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = 100; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; this.sun.shadow.radius = 2.2; scene.add(this.sun, this.sun.target); this.setShadow(2048, 90);
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); const d2 = new THREE.Mesh(this.dome.geometry, mat); d2.frustumCulled = false; this.envScene.add(d2);
    this.floor = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 6.4, 24, 1, false), new THREE.MeshBasicMaterial({ color: '#333', side: THREE.DoubleSide })); this.floor.position.y = -3.35; this.envScene.add(this.floor); // stands in for street and buildings in reflections
    this.envT = 9; this.cur = {}; this.wet = 0;
  }
  setShadow(size, range) { const s = this.sun.shadow; s.mapSize.set(size, size); s.map?.dispose(); s.map = null; this.range = range; Object.assign(s.camera, { left: -range, right: range, top: range, bottom: -range, near: 1, far: 620 }); s.camera.updateProjectionMatrix(); }
  update(dt, E, focus) {
    const a = ((E.hour - 6) / 12) * Math.PI, el = Math.sin(a) * 1.02 + E.sunHeight * 0.7, az = a + E.sunAngle * Math.PI / 180, S = this.u.uSun.value; S.set(Math.cos(az) * Math.cos(el), Math.sin(el), 0.42 * Math.cos(el)).normalize(); const up = S.y;
    this.u.uMoon.value.set(-S.x, Math.max(0.35, -S.y), -S.z).normalize(); this.u.uSunUp.value = up; const night = THREE.MathUtils.smoothstep(-up, -0.1, 0.12); U.uNight.value = night;
    const k = 1 - Math.exp(-dt * 1.2), c = this.cur; for (const q of ['clouds', 'fog', 'rain']) c[q] = c[q] === undefined ? E[q] : c[q] + (E[q] - c[q]) * k; this.wet += (Math.min(1, c.rain * 1.7) - this.wet) * (1 - Math.exp(-dt * (c.rain > 0.05 ? 0.35 : 0.06))); if (this.first === undefined) { this.wet = Math.min(1, c.rain * 1.7); this.first = 1; }
    U.uRain.value = c.rain; U.uWet.value = this.wet; U.uWind.value = 0.25 + c.rain * 0.7 + c.clouds * 0.2; const over = THREE.MathUtils.smoothstep(c.clouds, 0.55, 1); this.u.uClouds.value = c.clouds; this.u.uOver.value = over;
    const sk = SKIES[E.sky] || SKIES.natural; this.u.uTint.value.set(sk.tint); this.u.uTintK.value = sk.k; this.u.uStars.value = E.stars;
    const low = 1 - THREE.MathUtils.smoothstep(up, 0, 0.42), day = THREE.MathUtils.smoothstep(up, -0.02, 0.14), L = this.sun, col = (this._c ||= new THREE.Color()), t = (this._t ||= new THREE.Color());
    if (day > 0.001) { col.set('#fff3e2').lerp(t.set('#ff8a3d'), low * 0.85); L.color.copy(col); L.intensity = 4.4 * day * (1 - over * 0.93) * (1 - c.fog * 0.45); } else { L.color.set('#9db8ff'); L.intensity = 0.16 * night * (1 - over * 0.8); }
    if (sk.k) L.color.lerp(t.set(sk.tint), sk.k * 0.7); const D = day > 0.001 ? S : this.u.uMoon.value; this.dir = D;
    // Snap the shadow box to whole texels so shadow edges don't crawl as you move.
    const T = (this.range * 2) / L.shadow.mapSize.x, m = (this._m ||= new THREE.Matrix4()).lookAt(D, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(), f = focus.clone().applyMatrix4(inv); f.x = Math.round(f.x / T) * T; f.y = Math.round(f.y / T) * T; f.applyMatrix4(m); L.target.position.copy(f); L.position.copy(f).addScaledVector(D, 300);
    const lampOn = THREE.MathUtils.smoothstep(night + over * 0.25 + c.fog * 0.1, 0.35, 0.8); U.uLamp.value.setRGB(1.0, 0.70, 0.42).multiplyScalar(lampOn * 1.0); this.night = night; this.over = over; this.low = low; this.day = day;
    this.scene.environmentIntensity = (0.75 + over * 0.35) * E.ambient * (1 + night * 0.9); this.envT += dt; const key = `${E.hour.toFixed(1)}|${E.sky}|${c.clouds.toFixed(1)}|${E.sunAngle}|${E.sunHeight}`; if (key !== this.envKey && this.envT > 0.7) { this.envKey = key; this.envT = 0; this.bake(); }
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
    const m = (this.max = 700), pg = new THREE.BufferGeometry(); this.pp = new Float32Array(m * 3); this.pd = new Float32Array(m * 4); pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('aD', new THREE.BufferAttribute(this.pd, 4)); this.puffs = Array.from({ length: m }, () => ({ life: 0, v: new THREE.Vector3() })); this.next = 0;
    this.smoke = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uLit: this.rainU.uLit, uH: { value: 900 } }, transparent: true, depthWrite: false, ...alpha, vertexShader: 'attribute vec4 aD; varying vec2 vD; uniform float uH; void main(){ vec4 v = viewMatrix * vec4(position, 1.); vD = aD.yz; gl_Position = projectionMatrix * v; gl_PointSize = aD.x > 0. ? min(aD.x * uH / max(-v.z, .3), 420.) : 0.; }', fragmentShader: `varying vec2 vD; uniform float uLit; ${COMMON} void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float ht = floor(vD.y) / 10., n = fbm2(q * 3. + fract(vD.y) * 40.); float a = smoothstep(1., .1, r + n * .5 - .1) * vD.x; if (a < .004) discard; vec3 c = ht > 1.05 ? vec3(.045, .042, .04) : ht > .5 ? mix(vec3(9., 2.1, .25), vec3(14., 8., 2.6), clamp(n * 1.6 - r * .5, 0., 1.)) : vec3(.82, .84, .86) * uLit; gl_FragColor = vec4(c, a); }` })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 121; scene.add(this.smoke); this.steam = 0;
  }
  /** heat: 0 pale smoke, 1 fire and sparks, 1.1 black smoke. fall: how fast it drops. grow: how much it swells. */
  puff(x, y, z, vx, vy, vz, size, a, life, heat = 0, fall = 0, grow = 3.4) { const i = this.next++ % this.max, p = this.puffs[i]; p.life = p.full = life; p.a = a; p.size = size; p.v.set(vx, vy, vz); this.pp.set([x, y, z], i * 3); p.fall = fall; p.grow = grow; this.pd[i * 4 + 2] = Math.floor(heat * 10 + 0.5) + Math.random() * 0.99; }
  update(dt, cam, rain, sky, sheltered, height) {
    this.rainU.uT.value += dt; this.rainU.uAmt.value = sheltered ? 0 : rain; this.rain.visible = rain > 0.01 && !sheltered; this.rainU.uC.value.copy(cam.position); this.rainU.uLit.value = 0.10 + 0.75 * sky.day * (1 - sky.over * 0.35); this.smoke.material.uniforms.uH.value = height;
    this.steam -= dt; if (this.steam < 0) { this.steam = 0.22; const x = 50 + 100 * Math.round((cam.position.x - 50) / 100) + (Math.random() < 0.5 ? 1.9 : -1.9), z = Math.round(cam.position.z / 34) * 34 + 4; this.puff(x, 0.1, z, 0.15 - Math.random() * 0.3, 0.9 + Math.random() * 0.4, 0.1, 0.4, 0.06, 3.0); }
    for (let i = 0; i < this.max; i++) { const p = this.puffs[i], o = i * 4; if (p.life <= 0) { this.pd[o] = 0; continue; } p.life -= dt; const k = 1 - p.life / p.full; for (let q = 0; q < 3; q++) this.pp[i * 3 + q] += p.v.getComponent(q) * dt; p.v.multiplyScalar(Math.exp(-dt * 0.8)); p.v.y -= p.fall * dt; if (p.fall > 0 && this.pp[i * 3 + 1] < 0.03) { this.pp[i * 3 + 1] = 0.03; p.v.y *= -0.3; } this.pd[o] = p.life > 0 ? p.size * (1 + k * p.grow) : 0; this.pd[o + 1] = p.a * Math.sin(Math.min(1, k * 1.02) * Math.PI); }
    const g = this.smoke.geometry.attributes; g.position.needsUpdate = g.aD.needsUpdate = true;
  }
}
