import * as THREE from 'three';
import { patch, depthTwin } from '../core/materials.js';
import { NB, Rig } from './anim.js';

export const ROWS = 232, WALKERS = ['m1', 'f1', 'm2', 'f2', 'm3', 'f3', 'm4', 'f4', 'm5', 'f5', 'm6', 'm7'], SCALE = 2.6;
const BONE_VERT = /* glsl */`
attribute vec4 aBoneI, aBoneW; attribute float aKind; attribute vec2 aInst; attribute vec3 aDye; uniform highp sampler2D uBones; varying vec3 vPuv, vDye; varying float vKind;`;
const BONE_BEGIN = /* glsl */`
{ int row = int(aInst.x + .5); vec4 r0 = vec4(0.), r1 = vec4(0.), r2 = vec4(0.); for (int k = 0; k < 4; k++) { float w = aBoneW[k]; if (w < .002) continue; int c = int(aBoneI[k] + .5) * 3; r0 += w * texelFetch(uBones, ivec2(c, row), 0); r1 += w * texelFetch(uBones, ivec2(c + 1, row), 0); r2 += w * texelFetch(uBones, ivec2(c + 2, row), 0); }
  vec4 q = vec4(position, 1.); transformed = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
#ifdef STANDARD
  vec3 rn = vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)); transformedNormal = (viewMatrix * vec4(rn, 0.)).xyz; vNormal = normalize(transformedNormal);
#endif
  vPuv = vec3(uv, aInst.y); vDye = aDye; vKind = aKind; }`;
// Kinds: 0 skin, 1 clothes, 2 shoes, 3 hair, 4 eyes. Cloth marked with alpha 160 takes the dye color.
const FRAG = /* glsl */`
{ vec4 t = texture(uPpl, vPuv); if (vKind > 2.5 && vKind < 3.5) { float cut = .3 + .35 * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .3) * smoothstep(12., 3., length(vWorld1 - cameraPosition)); if (t.a < cut) discard; } diffuseColor.rgb = t.rgb; if (vKind > .5 && vKind < 1.5) diffuseColor.rgb = mix(t.rgb, vDye * (t.rgb / .305), smoothstep(.9, .7, t.a));
  float fd = length(vWorld1 - cameraPosition), nr = smoothstep(9., 1.5, fd); vec2 wq = vPuv.xy * 1024.; // weave in cloth, pores and an uneven sheen on skin
  if (vKind > .5 && vKind < 1.5) { float wv = sin(wq.x * 2.6) * sin(wq.y * 2.6), fz = vnoise2(wq * .09) - .5; diffuseColor.rgb *= 1. + nr * wv * .07 + fz * .12; } else if (vKind < .5) { float po = vnoise2(wq * 1.7), mo = vnoise2(wq * .06) - .5; diffuseColor.rgb *= 1. + nr * (po - .5) * .07; diffuseColor.r *= 1. + mo * .09; }
  roughT = vKind < .5 ? .4 + .2 * vnoise2(wq * .05) + .1 * nr * vnoise2(wq * 1.7) : vKind < 1.5 ? .86 : vKind < 2.5 ? .45 : vKind < 3.5 ? .58 + .25 * vnoise2(vPuv.xy * vec2(900., 60.)) : .05; diffuseColor.rgb *= 1. - .3 * uWet * step(.5, vKind) * step(vKind, 1.5); if (vKind > .5 && vKind < 3.) roughT = mix(roughT, .3, uWet * .6); }`;
export const BUMP = (map, uv, amt) => /* glsl */`
{ vec3 bn = ${map}.xyz * 2. - 1.; bn.xy *= ${amt}; vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(${uv}), duy = dFdy(${uv}); vec3 q0 = cross(dpy, normal), q1 = cross(normal, dpx), Tn = q0 * dux.x + q1 * duy.x, Bn = -(q0 * dux.y + q1 * duy.y); float dm = max(dot(Tn, Tn), dot(Bn, Bn)); if (dm > 1e-14) normal = normalize(mat3(Tn * inversesqrt(dm), Bn * inversesqrt(dm), normal) * bn); }`;

const get = async (f, kind) => { const r = await fetch(new URL('people/' + f, document.baseURI)); if (!r.ok) throw new Error(`${f} is missing`); return kind === 'json' ? r.json() : r.arrayBuffer(); };
const picture = async (f) => createImageBitmap(new Blob([await get(f)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
/** One texture sheet per person, stacked in an array so the whole crowd shares a material. */
function sheets(renderer, pics, size, srgb) {
  const gl = renderer.getContext(), t = new THREE.DataArrayTexture(null, size, size, pics.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; const id = gl.createTexture(), S = renderer.state;
  S.activeTexture(gl.TEXTURE0); S.bindTexture(gl.TEXTURE_2D_ARRAY, id); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, pics.length); S.pixelStorei?.(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); pics.forEach((p, i) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); p.close(); });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const an = renderer.extensions.get('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, renderer.capabilities.getMaxAnisotropy())); S.unbindTexture(); const P = renderer.properties.get(t); P.__webglTexture = id; P.__webglInit = true; P.__version = t.version; return t;
}
/** Loads every body: geometry at three levels of detail, joints, textures and the first-person arm. */
export async function loadCast(renderer) {
  const [meta, bin] = await Promise.all([get('people.json', 'json'), get('people.bin')]), names = Object.keys(meta).filter((n) => n[0] !== '_'), [c, n, armC, armN] = await Promise.all([Promise.all(names.map((k) => picture(k + '_c.webp'))), Promise.all(names.map((k) => picture(k + '_n.webp'))), picture('arm_c.webp'), picture('arm_n.webp')]);
  const uPpl = { value: sheets(renderer, c, 1024, true) }, uPplN = { value: sheets(renderer, n, 512, false) }, data = new Float32Array(ROWS * NB * 12), tex = new THREE.DataTexture(data, NB * 3, ROWS, THREE.RGBAFormat, THREE.FloatType), uBones = { value: tex }; tex.needsUpdate = true; const uniforms = { uPpl, uPplN, uBones }, fragHead = 'uniform highp sampler2DArray uPpl, uPplN; varying vec3 vPuv, vDye; varying float vKind;';
  const mat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'human', loose: 1, vertHead: BONE_VERT, begin: BONE_BEGIN, fragHead, frag: FRAG, uniforms, sss: ['skin', 'vKind < .5'], normal: `if (vKind > .5 && vKind < 1.5) ${BUMP('texture(uPplN, vPuv)', 'vPuv.xy', '1.')}` }), dep = depthTwin({ loose: 1, key: 'human', vertHead: BONE_VERT, begin: BONE_BEGIN, uniforms });
  const cast = { data, tex, mat, dep, who: {} }; names.forEach((k, layer) => { const m = meta[k], lod = m.lod.map(({ v, i, at }) => { const g = new THREE.BufferGeometry(), P = new Int16Array(bin, at[0], v * 4), N = new Int8Array(bin, at[1], v * 4), p = new Float32Array(v * 3), nn = new Float32Array(v * 3), kd = new Float32Array(v); for (let q = 0; q < v; q++) { for (let a = 0; a < 3; a++) { p[q * 3 + a] = (P[q * 4 + a] / 32767) * SCALE; nn[q * 3 + a] = N[q * 4 + a] / 127; } kd[q] = P[q * 4 + 3]; } const A = (n2, a, s, norm) => g.setAttribute(n2, new THREE.BufferAttribute(a, s, norm)); A('position', p, 3); A('normal', nn, 3); A('aKind', kd, 1); A('uv', new Uint16Array(bin, at[2], v * 2), 2, true); A('aBoneI', new Uint8Array(bin, at[3], v * 4), 4); A('aBoneW', new Uint8Array(bin, at[4], v * 4), 4, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, at[5], i), 1)); return g; }); cast.who[k] = { layer, lod, rig: new Rig(m.joints), height: m.height }; });
  const T = (p, srgb) => { const t = new THREE.Texture(p); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; }; cast.arm = { ...meta._arm, verts: new Float32Array(bin, meta._arm.at[0], meta._arm.v * 17), index: new Uint32Array(bin, meta._arm.at[1], meta._arm.i), map: T(armC, true), bump: T(armN, false) }; return cast;
}
