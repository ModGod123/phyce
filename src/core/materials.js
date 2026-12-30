import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { worldWarpGLSL } from '../trip/shaders.js';
import { byStage } from '../trip/effects.js';
import { HALF } from '../world/layout.js';
import { LAT } from './lattice.js';

const nW = byStage('world').length, vecs = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 1, 1));
// Uniforms shared by every material in the city. Changing a value here changes it everywhere.
export const U = {
  uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 }, uLamp: { value: new THREE.Color(0, 0, 0) }, uWind: { value: 0.4 },
  wA: { value: vecs(nW) }, wB: { value: vecs(nW) }, uFocus: { value: new THREE.Vector3() }, uFront: { value: 700 }, uWarpOn: { value: 0 }, uSafe: { value: 2.5 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSSS: { value: 1 }, uLat: { value: null }, uAlb: { value: null }, uDet: { value: null }, uPark: { value: new THREE.Vector4(-36, -36, 36, 136) }, uSignal: { value: 0 }, uCrease: { value: 1 },
};
const WARP = worldWarpGLSL();
// Soft shadows: sharp where things touch, blurring with the distance to whatever casts them. shadowRadius carries metres-to-texture scale.
{ const C = THREE.ShaderChunk, a = C.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = C.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'); if (a < 0 || b < 0) throw new Error('three.js changed its shadow shader'); C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, a) + /* glsl */`#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
  float jt = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), tx = 1. / shadowMapSize.x, zs = 0., zn = 0., seek = shadowRadius * .055;
  for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + .5) / 8.) * seek, t = float(i) * 2.399963 + jt; float d = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy + vec2(cos(t), sin(t)) * r)); if (d < shadowCoord.z) { zs += d; zn += 1.; } }
  if (zn > .5) { float w = clamp((shadowCoord.z - zs / zn) * shadowRadius * 1.6, tx * 1.1, seek * 1.5), s = 0.; for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + .5) / 16.) * w, t = float(i) * 2.399963 + jt; s += texture2DCompare(shadowMap, shadowCoord.xy + vec2(cos(t), sin(t)) * r, shadowCoord.z - r * .6); } shadow = s / 16.; }
` + C.shadowmap_pars_fragment.slice(b); }
// Sunlight that gets through thin or soft things: skin glows red at the shadow's edge, leaves light up from behind.
const THROUGH = (kind, mask) => /* glsl */`
if (uSSS > .5 && ${mask}) { vec3 Ls = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); float nl = dot(geometryNormal, Ls), sd = 1.;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  sd = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1., directionalLightShadows[0].shadowBias * 6., directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
#endif
  float vl = max(dot(geometryViewDir, -Ls), 0.); ${kind === 'leaf' ? 'reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.3, .3) * uSunCol * (max(-nl, 0.) * .5 + pow(vl, 5.) * 1.4) * mix(.25, 1., sd) * .42;' : 'float wr = max(smoothstep(-.5, .2, nl) - max(nl, 0.), 0.), rim = pow(1. - abs(dot(geometryNormal, geometryViewDir)), 2.); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .4, .26) * uSunCol * (wr * .16 * mix(.35, 1., sd) + pow(vl, 3.) * rim * .22 * mix(.2, 1., sd));'} }`;

const PROJECT = (lit) => /* glsl */`
vec4 wp4 = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4; vec3 org0 = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;
#else
  vec3 org0 = modelMatrix[3].xyz;
#endif
wp4 = modelMatrix * wp4; vec3 orig = wp4.xyz; vec3 warped = tripWarp(orig, org0);
${lit ? `vWorld0 = orig; vec3 nWorld = normalize(inverseTransformDirection(transformedNormal, viewMatrix)); vN0 = nWorld; vWorld1 = warped;
if (uWarpOn > .5 && distance(orig, uFocus) < 190.) { // far away, bent lighting is too small to see
  vec3 ta = normalize(abs(nWorld.y) < .9 ? cross(vec3(0., 1., 0.), nWorld) : cross(vec3(1., 0., 0.), nWorld)), tb = cross(nWorld, ta);
  vec3 na = cross(tripWarp(orig + ta * .5, org0) - warped, tripWarp(orig + tb * .5, org0) - warped);
  if (dot(na, na) > 1e-9) vNormal = normalize((viewMatrix * vec4(normalize(na), 0.)).xyz);
}` : ''}
wp4.xyz = warped; vec4 mvPosition = viewMatrix * wp4; gl_Position = projectionMatrix * mvPosition;
`;

// Streetlights sit on a fixed grid, so each pixel can work out its nearest lamps directly. A thousand lamps cost the same as four.
const LAMPS = /* glsl */`
if (uLamp.r > .001) {
  vec3 P0 = vWorld0; vec2 blk = 100. * floor(P0.xz / 100. + .5), road = 50. + 100. * floor(P0.xz / 100.);
  vec2 slot = blk + 30. * clamp(floor((P0.xz - blk) / 30. + .5), -1., 1.);
  for (int i = 0; i < 4; i++) {
    float sd = (i == 0 || i == 2) ? -1. : 1.; vec3 lp = i < 2 ? vec3(road.x + sd * 7.6, 7.7, slot.y) : vec3(slot.x, 7.7, road.y + sd * 7.6);
    if (lp.x > uPark.x && lp.x < uPark.z && lp.z > uPark.y && lp.z < uPark.w) continue;
    if (max(abs(lp.x), abs(lp.z)) > ${HALF + 10}.) continue;
    vec3 Ld = lp - P0; float d2 = dot(Ld, Ld); if (d2 > 900.) continue; vec3 Ln = Ld / sqrt(d2);
    float cone = smoothstep(.18, .8, Ln.y), win = 1. - smoothstep(300., 900., d2);
    directLight.direction = normalize((viewMatrix * vec4(Ln, 0.)).xyz); directLight.color = uLamp * cone * win * 460. / (d2 + 9.); directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}`;

/** Adds world bending, wetness and streetlights to a three.js material. `frag` runs right after the base colour is known. */
export function patch(mat, { vertHead = '', begin = '', fragHead = '', frag = '', rough = '', normal = '', glow = '', sss = null, loose = 0, uniforms = {}, lit = true, reflect = 'roughnessFactor', shine = '', coat = false, key = '' } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uLoose: { value: loose } }, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON}${WARP}uniform float uTime, uWind, uNight;\n${lit ? 'varying vec3 vWorld0, vN0, vWorld1;' : ''}\n${vertHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${begin}`)
      .replace('#include <project_vertex>', PROJECT(lit))
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(tripShadow(wp4.xyz), 1.);');
    if (!lit) return;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}varying vec3 vWorld0, vN0, vWorld1; uniform float uTime, uWet, uRain, uNight; uniform vec3 uLamp, uSunDir, uSunCol; uniform float uSSS; uniform vec4 uPark; precision highp sampler2DArray; uniform sampler2DArray uAlb, uDet;\n${fragHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat wetK = uWet; vec2 nTex = vec2(0.); float roughT = -1., metalT = -1., aoT = 1., coatT = 1., cabT = 0.; vec3 glowT = vec3(0.);\n${frag}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nif (roughT >= 0.) roughnessFactor = roughT;\n${rough}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (metalT >= 0.) metalnessFactor = metalT;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 gN = normalize(vN0), gT = abs(gN.y) > .9 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), gN)), gB = cross(gN, gT);
          vec3 off = gT * nTex.x + gB * nTex.y; normal = normalize(normal + (viewMatrix * vec4(off, 0.)).xyz); }
        ${normal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowT;\n${glow}`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${LAMPS}${sss ? THROUGH(...sss) : ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${coat ? 'material.clearcoat *= coatT;' : ''}`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${shine}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= aoT; reflectedLight.indirectSpecular *= aoT;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${mat.transparent ? '' : `gl_FragColor.a = clamp(1. - ${reflect} * 1.6, 0., 1.);`}`);
  };
  mat.customProgramCacheKey = () => key + (lit ? 'L' : 'D');
  if (mat.transparent) { mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor; }
  return mat;
}
// Shadow pass twin, so bent buildings cast bent shadows.
export function depthTwin(opts = {}, base = {}) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...base });
  return patch(m, { ...opts, lit: false, key: 'depth' + (opts.key || '') });
}

const SAMPLE = /* glsl */`
void layerAt(float ly, vec2 uv, out vec3 c, out vec2 n, out float r, out float ao){ vec4 a = texture(uAlb, vec3(uv, ly)), d = texture(uDet, vec3(uv, ly)); c = a.rgb * a.rgb; n = (d.rg - .5) * 2.; r = d.b; ao = d.a; }
`;
// Crash damage: each hurt car has a row of node offsets in uLat; its skin is moved by the eight nodes around each vertex.
const DENT_VERT = /* glsl */`
uniform sampler2D uLat; uniform float uCrease; attribute vec4 aPart, aDmg, aDoor; varying float vDmg, vBurn;
vec3 spinX(vec3 p, vec2 o, float a){ float c = cos(a), s = sin(a); p.yz -= o; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); p.yz += o; return p; }
vec3 spinY(vec3 p, vec2 o, float a){ float c = cos(a), s = sin(a); p.xz -= o; p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); p.xz += o; return p; }
vec3 dentAt(vec3 p){ if (aDmg.x < 0.) return vec3(0.); int row = int(aDmg.x + .5); vec3 h = texelFetch(uLat, ivec2(${LAT[0] * LAT[1] * LAT[2]}, row), 0).xyz, g = clamp(vec3(p.x / h.x * .5 + .5, p.y / h.y, p.z / h.z * .5 + .5), 0., 1.) * vec3(${LAT.map((n) => n - 1 + '.')}); ivec3 a = min(ivec3(g), ivec3(${LAT.map((n) => n - 2)})); vec3 f = g - vec3(a), s = vec3(0.);
  for (int c = 0; c < 8; c++) { ivec3 o = ivec3(c & 1, (c >> 1) & 1, c >> 2), n = a + o; vec3 w = mix(1. - f, f, vec3(o)); s += texelFetch(uLat, ivec2(n.z * ${LAT[0] * LAT[1]} + n.y * ${LAT[0]} + n.x, row), 0).xyz * w.x * w.y * w.z; } return s; }
vec3 crash(vec3 p, vec3 n){ vDmg = 0.; vBurn = aDoor.z; int id = int(aPart.x + .5); if (aDmg.x < 0.) return id == 5 ? spinY(p, aPart.yw, -aDoor.x) : id == 6 ? spinY(p, aPart.yw, aDoor.y) : p; if (id > 0 && (int(aDmg.y + .5) & (1 << id)) != 0) return vec3(0., .4, 0.);
  vec3 d = dentAt(p), q = p; if (id == 1) q = spinX(q, aPart.zw, aDmg.z); else if (id == 2) q = spinX(q, aPart.zw, -aDmg.w); else if (id == 5) q = spinY(q, aPart.yw, -aDoor.x); else if (id == 6) q = spinY(q, aPart.yw, aDoor.y);
  vDmg = length(d); q += d + n * (vnoise(p * 7.) + .6 * vnoise(p * 17.) + .3 * vnoise(p * 41.) - .95) * min(vDmg, .42) * .36 * uCrease; return q; }
`;
const PROP_VERT = 'attribute vec3 aCol; attribute vec4 aMat; varying vec3 vCol, vObj; varying vec4 vMat; varying vec2 vMUv;\n#ifdef HAS_TINT\nattribute vec3 aTint; attribute vec4 aState; varying vec3 vTint; varying vec4 vState;\n#endif';
const PROP_BEGIN = 'vCol = aCol;\n#ifdef USE_INSTANCING_COLOR\nvCol *= instanceColor;\n#endif\n vMat = aMat; vMUv = uv; vObj = position;\n#ifdef HAS_TINT\nvTint = aTint; vState = aState; transformed = crash(transformed, normal);\n#endif';
const PROP_FHEAD = 'varying vec3 vCol, vObj; varying vec4 vMat; varying vec2 vMUv;\n#ifdef HAS_TINT\nvarying vec3 vTint; varying vec4 vState; varying float vDmg, vBurn;\n#endif\n' + SAMPLE;
const PROP_FRAG = /* glsl */`
{ float ly = floor(vMat.x + .5); vec3 tc; vec2 tn; float tr, ta; layerAt(min(ly, 11.), vMUv * .25, tc, tn, tr, ta);
  diffuseColor.rgb = vCol * tc; roughT = clamp(vMat.y * mix(1., tr, .6), .04, 1.); metalT = vMat.z; aoT = ta; nTex = tn * .7;
  float up = clamp(vN0.y, 0., 1.);
  if (ly > 11.5 && ly < 19.5) { // inside a car: leather, cloth, carbon, veneer, grained plastic, carpet, brushed metal, lacquer
    cabT = 1.; roughT = vMat.y; aoT = 1.; nTex = vec2(0.); diffuseColor.rgb = vCol; vec2 p = vec2(vObj.x + vObj.z * .62, vObj.y + vObj.z * .79); float pd = length(vWorld1 - cameraPosition), nr = smoothstep(2.6, .5, pd);
    if (ly < 12.5 || (ly > 15.5 && ly < 16.5)) { float f = ly < 13. ? 520. : 900., g = vnoise2(p * f); nTex = vec2(vnoise2(p * f + vec2(.45, 0.)) - g, vnoise2(p * f + vec2(0., .45)) - g) * nr * (ly < 13. ? .5 : .35); diffuseColor.rgb *= ly < 13. ? .9 + .2 * vnoise2(p * 7.) : 1.; roughT += (g - .5) * .16 * nr; }
    else if (ly < 13.5) { float w = sin(p.x * 1100.) * sin(p.y * 1100.) * smoothstep(.6, .25, pd); diffuseColor.rgb *= 1. + .22 * w + .22 * (vnoise2(p * 260.) - .5) * nr; }
    else if (ly < 14.5) { vec2 q = p * 210., c = floor(q); float t = mod(c.x + c.y, 4.) < 2. ? 1. : 0.; diffuseColor.rgb *= mix(1., mix(.35, 1.7, t), nr); nTex = (t > .5 ? vec2(fract(q.x) - .5, 0.) : vec2(0., fract(q.y) - .5)) * .5 * nr; }
    else if (ly < 15.5) { float w = vnoise2(vec2(vObj.x * 5., (vObj.y + vObj.z) * 60.)), r = vnoise2(vec2(vObj.x * 1.6, (vObj.y + vObj.z) * 13. + w * .8)); diffuseColor.rgb *= .5 + .75 * smoothstep(.2, .8, fract(r * 5. + w * .3)) * .6 + .35 * w; }
    else if (ly < 17.5) { float g = vnoise2(p * 700.) * .6 + vnoise2(p * 190.) * .4; diffuseColor.rgb *= .65 + .7 * mix(.5, g, nr); }
    else if (ly < 18.5) { float g = vnoise2(vec2(vObj.x * 25., (vObj.y + vObj.z) * 1500.)); diffuseColor.rgb *= 1. + .16 * (g - .5) * nr; roughT *= .85 + .4 * g; }
  }
  #ifdef HAS_TINT
  if (ly > 19.5) { float seed = fract(vState.w), pd = length(vWorld1 - cameraPosition), nr = smoothstep(6., 1.2, pd); vec2 fc = floor(vMUv * 700.); vec2 fl = vec2(fract(sin(dot(fc, vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(fc, vec2(39.346, 11.135))) * 24634.6345)) - .5; float vw = clamp(dot(normalize(cameraPosition - vWorld1), vN0), 0., 1.); // metallic flakes under a clear coat, darker at glancing angles
    diffuseColor.rgb = vTint * mix(.6, 1.08, vw); roughT = vMat.y * (.85 + .3 * vnoise2(vMUv * 2.3 + seed * 9.)); nTex = fl * .05 * nr * step(.35, seed); diffuseColor.rgb *= 1. + (fl.x * fl.x * 4. - .3) * .12 * nr * step(.35, seed); aoT = 1.;
    float low = smoothstep(.85, .18, vWorld0.y) * (.35 + .65 * vnoise2(vMUv * 5. + seed * 40.)) + .25 * smoothstep(.55, .9, vnoise2(vMUv * 1.7 + seed * 17.)), dirt = clamp(low * (.1 + .6 * seed * seed), 0., .7) * (1. - .6 * uWet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .165, .135), dirt); roughT = mix(roughT, .85, dirt); coatT = 1. - dirt; metalT *= 1. - dirt; }
  if (ly < 19.5) coatT = (ly > 13.5 && ly < 15.5) || ly > 18.5 ? 1. : cabT > .5 ? 0. : smoothstep(.34, .1, vMat.y) * (1. - vMat.z); // only paint, lenses and varnish are lacquered: rubber, cloth and bare metal are not
  if (vDmg > .015) { float sc = smoothstep(.02, .28, vDmg) * smoothstep(.42, .7, vnoise2(vMUv * 13.) * .6 + vnoise2(vMUv * 47.) * .4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .20, .21), sc); roughT = mix(roughT, .6, sc); coatT *= 1. - sc; }
  diffuseColor.rgb *= 1. - .94 * vBurn; roughT = mix(roughT, .95, vBurn); coatT *= 1. - vBurn;
  #endif
  if (vMat.w > 0.) {
    float g = vMat.w * 3.;
    #ifdef HAS_TINT
    if (vMat.w > 4.5) { float ph = fract(uTime * 2.4), a = step(.5, ph), bl = step(-.3, sin(ph * 25.)); g = vState.w > 1.5 ? .4 + 22. * bl * (vMat.w > 5.5 ? a : 1. - a) : .12; } else if (vMat.w > 3.5) g = vState.z * 7.; else if (vMat.w > 2.5) g = .25 + vState.x * 1.1 + vState.y * 7.; else if (vMat.w > 1.5) g = .1 + vState.x * 14.;
    #else
    if (vMat.w > 1.5) g = uLamp.r * 9.;
    #endif
    glowT = vCol * g;
  }
  float w = uWet * (.45 + .55 * up) * (1. - cabT); if (ly < 19.) diffuseColor.rgb *= 1. - .38 * w * (1. - vMat.z); roughT = mix(roughT, roughT * .45, w);
  // Rain running down upright surfaces
  if (uRain > .01) { float dr = vnoise2(vec2(vMUv.x * 14., vMUv.y * 1.5 + uTime * 1.6)); nTex += (dr - .5) * .25 * uRain; }
}`;
/** Light bounced back onto things held close to the eyes; the game sets it from the sky each frame. */
export const FILL = { value: 0.1 };
export const PROP = { vertHead: PROP_VERT, begin: PROP_BEGIN, fragHead: PROP_FHEAD, frag: PROP_FRAG };
/** Light under a roof comes in sideways through the windows: less of it, less blue, and hardly any mirror of the sky. */
export const CABIN = 'if (cabT > .5) { float cl = dot(iblIrradiance, vec3(.3, .4, .3)); iblIrradiance = mix(vec3(1.06, 1., .93) * cl, iblIrradiance, .25) * 2.6; radiance = mix(vec3(dot(radiance, vec3(.3, .4, .3))), radiance, .35) * .45; }';
export const cityMaterial = () => patch(new THREE.MeshStandardMaterial(), { vertHead: PROP_VERT, begin: PROP_BEGIN, fragHead: PROP_FHEAD, frag: PROP_FRAG, key: 'city' });
export const looseMaterial = () => patch(new THREE.MeshStandardMaterial(), { vertHead: PROP_VERT, begin: PROP_BEGIN, fragHead: PROP_FHEAD, frag: PROP_FRAG, loose: 1, shine: CABIN, key: 'loose' });
const CRUMPLE = 'if (vDmg > .02) { vec3 fc = normalize(cross(dFdx(vWorld1), dFdy(vWorld1))); fc = normalize((viewMatrix * vec4(fc, 0.)).xyz); fc *= sign(dot(fc, normal)); normal = normalize(mix(normal, fc, smoothstep(.02, .2, vDmg) * .8)); nonPerturbedNormal = normal; }';
export const carDepth = () => { const m = depthTwin({ loose: 1, key: 'cardent', vertHead: DENT_VERT, begin: 'transformed = crash(transformed, normal);' }); return m; };
export const carMaterial = () => { const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.035, side: THREE.DoubleSide }); m.defines = { ...m.defines, HAS_TINT: 1 }; return patch(m, { vertHead: PROP_VERT + '\n' + DENT_VERT, begin: PROP_BEGIN, fragHead: PROP_FHEAD, frag: PROP_FRAG, normal: CRUMPLE, reflect: '1.', shine: 'radiance *= 1.25; clearcoatRadiance *= 1.7;' + CABIN + 'if (cabT > .5) clearcoatRadiance *= .3;', coat: true, loose: 1, key: 'car' }); };
export const glassMaterial = () => patch(new THREE.MeshStandardMaterial({ color: '#0b1214', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), { loose: 1, key: 'glass', vertHead: 'attribute vec4 aMat, aGlass; varying float vBreak, vPane; varying vec3 vLoc;\n' + DENT_VERT, begin: 'int pn = int(aMat.x + .5); vPane = pn == 0 ? 0. : 1.; vBreak = pn == 0 ? aGlass.x : pn == 1 ? aGlass.y : pn == 2 ? aGlass.z : aGlass.w; vLoc = position; transformed = crash(transformed, normal);', fragHead: 'varying float vBreak, vPane; varying vec3 vLoc;', frag: `float fz = 1. - abs(dot(normalize(vN0), normalize(cameraPosition - vWorld1))); diffuseColor.a = mix(mix(.2, .42, vPane), .9, pow(fz, 3.));
if (vBreak > .01) { vec2 q = vec2(vLoc.x + vLoc.z * .4, vLoc.y) * 9., ip = floor(q), fp = fract(q); float d1 = 9., d2 = 9., id = 0.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + hash22(ip + g) - fp; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = hash21(ip + g); } else d2 = min(d2, d); }
  if (vBreak > .95 && (id > .12 || vLoc.y > 9.)) discard; float cr = smoothstep(.09, .0, sqrt(d2) - sqrt(d1)) * vBreak * 1.5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), min(cr, 1.)); diffuseColor.a = max(diffuseColor.a, cr * .75); roughT = .3; }` });

// ── Ground: road markings, crossings, puddles and wear are computed from world position, so they stay sharp up close.
export const groundMaterial = () => patch(new THREE.MeshStandardMaterial(), { key: 'ground', fragHead: SAMPLE + /* glsl */`
float bar(float d, float w){ float a = fwidth(d) + 1e-4; return 1. - smoothstep(w - a * .5, w + a, abs(d)); }
`, frag: /* glsl */`
{ vec2 g = vWorld0.xz; vec3 c, c2; vec2 n, n2; float r, a, r2, a2; layerAt(0., g * .22, c, n, r, a); layerAt(0., g.yx * .061 + .37, c2, n2, r2, a2); c = mix(c, c2, .4); n = mix(n, n2, .3);
  float big = fbm2(g * .035); c *= 1.5 * (.72 + .7 * big);
  vec2 rd = g - (50. + 100. * floor(g / 100.)); vec2 rc = rd; // offset from the nearest road centre on each axis
  vec2 ar = abs(rc); bool inX = ar.x < 9.4, inZ = ar.y < 9.4; float edge = 455.; bool city = max(abs(g.x), abs(g.y)) < ${HALF + 10}.;
  bool park = g.x > uPark.x - 5. && g.x < uPark.z + 5. && g.y > uPark.y - 5. && g.y < uPark.w + 5.;
  float paint = 0.; vec3 pc = vec3(.62, .62, .58);
  if (city && !park) {
    float across = inX ? rc.x : rc.y, along = inX ? rc.y : rc.x; // position inside this street
    if (inX != inZ) {
      float m = abs(along) - 9.4; // distance past the junction
      if (m > 6.2) { float dash = step(fract(along / 9.), .38); paint = max(paint, bar(abs(across) - 3.5, .06) * dash); float yl = bar(abs(across) - .16, .055); if (yl > 0.) { paint = max(paint, yl); pc = vec3(.62, .42, .06); } 
        paint = max(paint, bar(abs(across) - 7., .045) * step(8., m)); }
      if (m > 1.1 && m < 4.3) { float z = fract(across / 1.15); paint = max(paint, smoothstep(.0, .04, z) * smoothstep(.54, .5, z) * step(abs(across), 9.)); }
      float side = across * sign(along) * (inX ? 1. : -1.); if (m > 5. && m < 5.45 && side > 0.) paint = max(paint, step(abs(across), 7.));
      c *= 1. - .22 * smoothstep(1.1, .2, abs(abs(abs(across) - 3.4) - .85)) * big; // tyre wear
      c *= 1. - .3 * smoothstep(1.4, 0., abs(abs(across) - 9.4)) ; // gutter dirt
    }
    vec2 mh = vec2(abs(across) - 1.9, mod(along + 13., 34.) - 17.); float md = length(mh);
    if (md < .42 && inX != inZ) { float k = smoothstep(.42, .39, md); vec2 wv = sin(mh * 48.); c = mix(c, vec3(.055) * (1. + .6 * wv.x * wv.y), k); r = .5; metalT = .6 * k; n *= .3; }
  }
  // Repair patches
  vec2 pcid = floor(g / 7.); float ph = hash21(pcid); vec2 pl = abs(fract(g / 7.) - .5) * 7.; if (ph > .9 && pl.x < 1. + ph * 1.5 && pl.y < 1.6) { c *= .62; r = .95; }
  float wear = smoothstep(.25, .75, fbm2(g * 1.4)) * .55 + .45; c = mix(c, pc * (.8 + .3 * big), paint * wear); 
  float pud = smoothstep(.50, .62, fbm2(g * .11 + 7.) + uWet * .14 - .04) * uWet; float w = uWet;
  diffuseColor.rgb = c * mix(1., .52, w); roughT = mix(mix(r, .42, w * .8), .03, pud); aoT = a; nTex = n * mix(.9, .0, pud);
  if (uRain > .01 && length(vWorld1 - cameraPosition) < 45.) { vec2 rp = g * 2.2; for (int k = 0; k < 2; k++) { vec2 ic = floor(rp), fc = fract(rp) - .5; vec2 h2 = hash22(ic + float(k) * 9.); float tt = fract(uTime * 1.3 + h2.x * 7.), dd = length(fc - (h2 - .5) * .5); float ring = sin((dd - tt * .5) * 46.) * smoothstep(.09, .0, abs(dd - tt * .45)) * (1. - tt); nTex += ring * normalize(fc + 1e-4) * .35 * uRain * (.25 + pud); rp = rp * 1.31 + 4.; } }
}` });

// ── Facades: windows, frames, sills, blinds and lit rooms, all worked out per pixel.
// aFac = style, seed, bay width, floor height.  0 curtain glass, 1 brick, 2 ribbon concrete, 3 deco stone, 4 plaster flats, 5 shopfront, 6 metal shed, 7 blank
export const facadeMaterial = () => patch(new THREE.MeshStandardMaterial(), { key: 'facade', vertHead: 'attribute vec3 aCol; attribute vec4 aMat, aFac; varying vec3 vCol; varying vec2 vMUv; varying vec4 vFac;', begin: 'vCol = aCol; vMUv = uv; vFac = aFac;', fragHead: SAMPLE + /* glsl */`varying vec3 vCol; varying vec2 vMUv; varying vec4 vFac;
float boxm(vec2 p, vec2 b, float aa){ vec2 d = abs(p) - b; return smoothstep(aa, -aa, max(d.x, d.y)); }
vec3 room(vec2 q, vec3 v, vec2 size, float dep, vec2 id, float lit, float shop, out float alb){
  // Ray against the inside of a box: a real room behind each pane without extra geometry.
  vec3 ro = vec3(q, 0.), rd = v, inv = 1. / (abs(rd) + 1e-4) * sign(rd + 1e-6); vec3 lo = vec3(-size.x * .5, -size.y * .5, 0.), hi = vec3(size.x * .5, size.y * .5, dep);
  vec3 tt = max((lo - ro) * inv, (hi - ro) * inv); float t = min(tt.x, min(tt.y, tt.z)); vec3 h = ro + rd * t; float r1 = hash21(id + 3.1), r2 = hash21(id + 8.7);
  vec3 wall = mix(mix(vec3(.55,.48,.38), vec3(.40,.46,.50), r1), vec3(.62,.58,.52), r2), c;
  float side = t == tt.z ? h.x / size.x : h.z / dep, hy = h.y / size.y + .5; // position along the wall we hit, and height 0..1
  if (t != tt.y) { c = wall * (t == tt.z ? 1. : .8);
    if (shop > .5) { vec2 g = vec2(side * (t == tt.z ? 11. : 14.) + r1 * 9., hy * 6.); vec2 gi = floor(g), gf = fract(g); float it = hash21(gi + id), tall = .45 + .45 * fract(it * 7.); vec3 pc3 = mix(vec3(.55,.2,.12), vec3(.15,.35,.45), step(.5, fract(it * 3.7))); pc3 = mix(pc3, vec3(.8,.7,.45), step(.72, fract(it * 5.3))); float stock = step(gf.y, tall) * step(.1, gf.x) * step(gf.x, .86) * step(.16, it) * step(gi.y, 3.5); c = mix(wall * .55, pc3, stock); c *= gf.y > .93 && gi.y < 4. ? .25 : 1.; }
    else { float fw = step(abs(side - .18 + .3 * r1), .1) * step(abs(hy - .58), .13); c = mix(c, vec3(r1, r2, .4) * .6, fw); float dr = step(abs(side + .27), .1) * step(hy, .7) * step(.4, r2); c = mix(c, vec3(.22,.15,.1), dr); float so = step(abs(side - .1), .22) * step(hy, .24) * step(r2, .7); c = mix(c, vec3(.25 + .3 * r2, .2, .2 + .2 * r1), so); } }
  else if (t == tt.y) c = rd.y > 0. ? vec3(.75) : mix(vec3(.24,.17,.11), vec3(.3,.3,.32), shop); else c = wall * .8;
  float lamp = exp(-length(h - vec3(0., size.y * .42, dep * .45)) * .42); alb = 1.;
  vec3 tone = mix(vec3(1., .72, .42), vec3(.82, .9, 1.), step(.72, r1) * (1. - shop * .5)); if (r2 > .94 && shop < .5) tone = vec3(.35,.5,1.2) * (.7 + .3 * vnoise2(vec2(uTime * 3., r1 * 90.)));
  return c * (lit * tone * (.16 + 1.25 * lamp) + .05);
}
`, frag: /* glsl */`
{ float st = floor(vFac.x + .5), sd = vFac.y; vec2 uv = vMUv, bay = max(vFac.zw, vec2(.5)); vec3 gN = normalize(vN0), gT = normalize(cross(vec3(0., 1., 0.), gN) + 1e-6);
  vec3 vd = normalize(vWorld1 - cameraPosition); vec3 vt = vec3(dot(vd, gT), vd.y, max(-dot(vd, gN), .05));
  float ly = st < .5 ? 5. : st < 1.5 ? 2. : st < 2.5 ? 3. : st < 3.5 ? 4. : st < 4.5 ? 3. : st < 5.5 ? 4. : st < 6.5 ? 5. : (sd > .5 ? 2. : 3.);
  vec3 wc; vec2 wn; float wr, wa; layerAt(ly, uv * .25, wc, wn, wr, wa); wc *= vCol;
  float dirt = fbm2(vec2(uv.x * .35, uv.y * .06) + sd * 9.); wc *= .74 + .42 * dirt; wc *= .82 + .18 * smoothstep(0., 3., uv.y);
  vec2 cell = floor(uv / bay), q = (fract(uv / bay) - .5) * bay; float aa = max(fwidth(uv.x), fwidth(uv.y)) * .75 + 1e-4;
  vec2 hw = st < .5 ? bay * .5 - vec2(.05, .05) : st < 1.5 ? vec2(.62, .92) : st < 2.5 ? vec2(bay.x * .5 - .04, .85) : st < 3.5 ? vec2(bay.x * .5 - .42, bay.y * .5 - .38) : st < 4.5 ? vec2(.58, .95) : st < 5.5 ? vec2(bay.x * .5 - .16, bay.y * .5 - .3) : vec2(.9, .5);
  vec2 off = st > 4.5 && st < 5.5 ? vec2(0., -.12) : vec2(0.); float win = st > 6.5 ? 0. : 1.; if (st > 5.5 && st < 6.5 && mod(cell.y, 2.) < .5) win = 0.;
  if (st < 5.5 && st > .5 && uv.y < .35) win = 0.;
  float rec = st < .5 ? .04 : st < 5.5 && st > 4.5 ? .3 : .22; vec2 w0 = q - off; float inOpen = boxm(w0, hw, aa) * win;
  vec2 w1 = w0 + vt.xy / vt.z * rec; float inGlass = boxm(w1, hw, aa) * inOpen; // recessed pane: the reveal shows where the shifted point leaves the opening
  float far = smoothstep(.25, 1.2, aa);
  vec2 mull = st < .5 ? vec2(0.) : st < 1.5 ? vec2(0., .001) : vec2(.001, 0.); float fr = 1. - boxm(w1, hw - .06, aa);
  if (st > .5 && st < 1.5) fr = max(fr, smoothstep(.035 + aa, .035, abs(w1.y))); if (st > 3.5 && st < 4.5) fr = max(fr, smoothstep(.03 + aa, .03, abs(w1.x))); if (st > 4.5) fr = max(fr, smoothstep(.04 + aa, .04, abs(w1.y - hw.y + .7)));
  float shop = st > 4.5 && st < 5.5 ? 1. : 0.; vec2 id = cell + floor(sd * 517.) + floor(vN0.xz * 3. + .5) * 31.;
  vec2 rid = st < .5 || (st > 1.5 && st < 2.5) ? vec2(floor(cell.x / 2.), cell.y) + floor(sd * 517.) : id; float on = hash21(rid + 2.3);
  float busy = shop > .5 ? .85 : mix(.0, .46, smoothstep(.15, .7, uNight)); float lit = step(1. - busy, on) * (shop > .5 ? .35 + 1.15 * uNight : 1.15 * smoothstep(.1, .5, uNight));
  float al; vec3 rm = room(w1, vt, bay * vec2(1., 1.), shop > .5 ? 6. : 4.2, id, lit, shop, al);
  float bl = hash21(id + 5.5); float blind = shop > .5 || st < .5 ? 0. : step(hw.y - 2. * hw.y * bl * step(.45, hash21(id + 1.7)), w1.y) * step(.45, hash21(id + 1.7)); rm = mix(rm, vec3(.55,.52,.46) * (.1 + lit * .42), blind);
  rm = mix(rm, vec3(.2,.16,.11) * (.2 + lit * 1.5), far * .7);
  vec3 frameC = st < .5 ? vec3(.10,.11,.12) : mix(vec3(.62,.6,.56), vec3(.05,.06,.06), step(.5, fract(sd * 7.7)));
  // Wall relief per style
  vec2 rl = vec2(0.); if (st > 2.5 && st < 3.5) { float e = abs(q.x) - (bay.x * .5 - .3); rl.x = sign(q.x) * smoothstep(.06, .0, abs(e)) * .7; wc *= 1. - .25 * smoothstep(.05, .0, abs(e)); float sp2 = step(abs(q.y), .4) ; }
  if (st > .5 && st < 5.5) { float sill = boxm(w0 - vec2(0., -hw.y - .07), vec2(hw.x + .1, .07), aa) * win; wc = mix(wc, vec3(.5,.48,.44), sill * .8); if (st < 1.5) { float lt = boxm(w0 - vec2(0., hw.y + .13), vec2(hw.x + .12, .13), aa) * win; wc = mix(wc, vCol * .75 + .12, lt * .8); wn *= 1. - lt; } wc *= 1. - .28 * boxm(w0 - vec2(0., -hw.y - .55), vec2(hw.x, .4), .2) * dirt * win; }
  if (st > 5.5 && st < 6.5) { rl.x = sin(uv.x * 22.) * .5; wc *= .85 + .15 * sin(uv.x * 22.); }
  vec3 reveal = wc * .45; vec3 wall = mix(wc, reveal, inOpen * (1. - inGlass)); vec3 fcol = mix(vec3(.012, .016, .018), frameC, fr);
  diffuseColor.rgb = mix(wall, fcol, inGlass); float gl = inGlass * (1. - fr); glowT = rm * gl; 
  float fresh = pow(1. - vt.z, 3.); glowT *= 1. - .75 * fresh; 
  roughT = mix(wr, mix(.04, .45, fr), inGlass); metalT = mix(st < .5 || st > 5.5 && st < 6.5 ? .35 : 0., gl * .55, inGlass); if (gl > .5) diffuseColor.rgb = mix(vec3(.10,.13,.14), vCol * .55, st < .5 ? .75 : .15);
  aoT = mix(wa, 1., inGlass); nTex = mix(wn * .8 + rl, (vec2(vnoise2(cell + 3.), vnoise2(cell + 9.)) - .5) * .035, inGlass) * (1. - far * .6);
  if (uWet > .01) { diffuseColor.rgb *= 1. - .3 * uWet * (1. - inGlass); roughT = mix(roughT, roughT * .55, uWet * .7); }
}` });

export const signMaterial = (map) => patch(new THREE.MeshStandardMaterial({ map, roughness: 0.45 }), { key: 'sign', glow: 'totalEmissiveRadiance += diffuseColor.rgb * (.06 + uNight * 2.6);' });
