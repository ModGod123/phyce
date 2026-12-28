import * as THREE from 'three';
import { COMMON, QUAD_VERT } from './glsl.js';

export const LAYERS = 12;
const GEN = /* glsl */`
precision highp float; varying vec2 vUv; uniform int uLayer; uniform float uSize;
${COMMON}
// Noise that repeats exactly every P cells, so the textures tile without seams.
float pn(vec2 p, float P){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 a = mod(i, P), b = mod(i + 1., P);
  return mix(mix(hash21(a), hash21(vec2(b.x, a.y)), f.x), mix(hash21(vec2(a.x, b.y)), hash21(b), f.x), f.y); }
float pf(vec2 u, float P){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * pn(u * P, P); P *= 2.; a *= .5; } return s; }
float pcell(vec2 u, float P, out float id){ vec2 p = u * P, i = floor(p), f = fract(p); float d = 9.; id = 0.; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 g = vec2(x,y), c = mod(i+g, P), h = hash22(c+3.); float l = length(g + h - f); if (l < d) { d = l; id = hash21(c); } } return d; }
float crack(vec2 u, float P){ float n = abs(pf(u + .02 * pf(u.yx, 8.), P) - .48); return smoothstep(.012, .0, n); }
// returns colour + height; r = roughness
vec4 surf(vec2 u, out float r){
  float f = pf(u, 4.), g = pn(u * 512., 512.), g2 = pn(u * 256., 256.), id; vec3 c = vec3(.5); float h = .5; r = .85;
  if (uLayer == 0) { float d = pcell(u, 160., id); float s = smoothstep(.55, .15, d); c = mix(vec3(.045,.046,.05), vec3(.05,.05,.052) + .11 * id * id, s) * (.75 + .5 * f); h = s * .35 + f * .3; float k = crack(u, 3.); c *= 1. - .6 * k; h -= k * .5; r = .9 - .12 * s; }
  else if (uLayer == 1) { vec2 q = u * 4.; vec2 b = abs(fract(q) - .5); float j = smoothstep(.488, .497, max(b.x, b.y)); id = hash21(mod(floor(q), 4.)); c = vec3(.40,.39,.37) * (.72 + .35 * f + .12 * id + .10 * g); float st = smoothstep(.62, .8, pf(u + .3, 6.)); c *= 1. - .25 * st; h = .6 + .1 * f + .06 * g - j * .5; c *= 1. - .55 * j; r = .86; }
  else if (uLayer == 2) { vec2 q = u * vec2(16., 48.); q.x += .5 * mod(floor(q.y), 2.); vec2 i = floor(q), b = fract(q); float mx = min(b.x, 1. - b.x) / 1.4 * 3., my = min(b.y, 1. - b.y); float m = smoothstep(.04, .13, min(mx, my) + .04 * (g2 - .5)); id = hash21(mod(i, vec2(16., 48.))); c = mix(vec3(.42,.40,.37) * (.8 + .3 * g), mix(vec3(.80,.74,.70), vec3(1.05,1.,.97), id) * (.68 + .5 * f) * (.82 + .3 * g2), m); h = m * (.6 + .15 * id) + .15 * g2; r = .88; }
  else if (uLayer == 3) { c = vec3(.86) * (.82 + .28 * f) * (.95 + .08 * g); float d = smoothstep(.55, .85, pf(u * vec2(1., 1.) + .7, 8.)); c *= 1. - .15 * d; h = .5 + .25 * pf(u, 32.) + .05 * g; r = .9; }
  else if (uLayer == 4) { vec2 q = u * vec2(4., 8.); q.x += .5 * mod(floor(q.y), 2.); vec2 b = fract(q); float j = min(min(b.x, 1. - b.x) * 2., min(b.y, 1. - b.y)); float m = smoothstep(.012, .035, j); id = hash21(mod(floor(q), vec2(4., 8.))); c = vec3(.84,.82,.78) * (.72 + .22 * id + .25 * f) * (.94 + .12 * g2); c *= mix(.74, 1., m); h = m * .4 + .2 * pf(u, 24.); r = .78; }
  else if (uLayer == 5) { vec2 q = u * vec2(4., 2.); vec2 b = abs(fract(q) - .5); float j = smoothstep(.49, .498, max(b.x, b.y)); c = vec3(.8) * (.9 + .1 * pn(u * vec2(4., 512.), 512.)) * (.92 + .16 * f); c *= 1. - .6 * j; h = .6 - j * .5; r = .34 + .2 * f; }
  else if (uLayer == 6) { float a = pn(u * vec2(256., 128.), 256.), b = pn(u.yx * vec2(256., 128.) + 9., 256.); c = mix(vec3(.05,.09,.022), vec3(.16,.23,.06), a * .6 + b * .4) * (.6 + .8 * f); h = a * .6 + b * .4; r = .95; }
  else if (uLayer == 7) { float d = pcell(u, 64., id); c = vec3(.34,.33,.31) * (.6 + .6 * id) * (.7 + .5 * f); h = 1. - d; r = .95; }
  else if (uLayer == 8) { float pl = floor(u.x * 22.); id = hash21(vec2(pl, 2.)); float gr = pn(vec2(u.x * 128. + 3. * pn(u * vec2(16., 4.), 16.), u.y * 8. + id * 7.), 128.); float j = smoothstep(.46, .49, abs(fract(u.x * 22.) - .5)); c = mix(vec3(.30,.19,.11), vec3(.46,.31,.19), gr) * (.75 + .4 * id); c *= 1. - .7 * j; h = .5 + .2 * gr - j * .5; r = .6 + .15 * gr; }
  else if (uLayer == 9) { c = vec3(.97) * (.97 + .04 * f); h = .5; r = 1.; }
  else if (uLayer == 10) { float rr = pf(u * vec2(1., 1.), 4.); float k = pn(vec2(u.x * 32. + rr * 6., u.y * 6.), 32.); c = mix(vec3(.09,.065,.045), vec3(.26,.20,.15), k) * (.7 + .5 * f); h = k; r = .95; }
  else { vec2 q = u * 16.; vec2 b = abs(fract(q) - .5); float j = smoothstep(.45, .48, max(b.x, b.y)); id = hash21(mod(floor(q), 16.)); c = vec3(.86) * (.86 + .16 * id); c = mix(c, vec3(.35), j); h = .7 - j * .4; r = mix(.18, .9, j); }
  return vec4(c, h);
}
`;
export function buildTextures(renderer, size = 1024) {
  const make = () => { const t = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; return t; };
  const albedo = make(), detail = make();
  const uniforms = { uLayer: { value: 0 }, uSize: { value: size } };
  const mk = (main) => new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: GEN + main, uniforms, depthTest: false, depthWrite: false });
  const mA = mk('void main(){ float r; vec4 s = surf(vUv, r); gl_FragColor = vec4(sqrt(clamp(s.rgb, 0., 1.)), clamp(s.a, 0., 1.)); }');
  const mD = mk('void main(){ float r, q; float e = 1. / uSize; float h = surf(vUv, r).a; float hx = surf(vUv + vec2(e, 0.), q).a, hy = surf(vUv + vec2(0., e), q).a; vec2 n = vec2(h - hx, h - hy) * 2.2; gl_FragColor = vec4(clamp(n * .5 + .5, 0., 1.), r, .55 + .45 * smoothstep(.0, .5, h)); }');
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mA), scene = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scene.add(quad);
  for (const [rt, m] of [[albedo, mA], [detail, mD]]) { quad.material = m; for (let l = 0; l < LAYERS; l++) { uniforms.uLayer.value = l; m.uniformsNeedUpdate = true; renderer.setRenderTarget(rt, l); renderer.render(scene, cam); } }
  // three.js doesn't build mipmaps for array targets, so ask for them directly; without them distant brick shimmers.
  const gl = renderer.getContext(); for (const rt of [albedo, detail]) { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(rt.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture(); }
  renderer.setRenderTarget(null); mA.dispose(); mD.dispose(); quad.geometry.dispose();
  return { albedo: albedo.texture, detail: detail.texture, dispose: () => { albedo.dispose(); detail.dispose(); } };
}

// Invented shop names and adverts, drawn once into an atlas (8 columns × 8 rows, 4:1 cells).
export const SIGNS = ['NIGHT LAUNDRY', 'Orbit Diner', 'HALF MOON BAR', 'PAPER TIGER', 'Velvet Hour', 'LUCKY FERN', 'Slow Motion Coffee', 'HOTEL ANTLER', 'Ninth Wave Records', 'PIGEON & SON', 'Glasshouse', 'OPTICIAN', 'Marrow Books', 'KITE NOODLES', 'The Long Room', 'Copper Kettle', 'ARCADE', 'Saltwater', 'Moth & Flame', 'PAWN', 'Low Tide Oysters', 'BIRDSONG RADIO', 'Tilt', 'Dr. Ames, Dentist', 'GOOD KEYS', 'Fig Bakery', 'ELEVATOR', 'Small Hours', 'Echo Cinema', 'ROOMS', 'Wren Florist', 'PARKING'];
export function buildSigns(renderer) {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const bg = ['#101418', '#5b1018', '#0d3b36', '#f0ead8', '#1c2c5b', '#d9a21b', '#241a14', '#e8e8e8'], fg = ['#ff5a4d', '#ffe2a8', '#8effc9', '#1a1a1a', '#9fd0ff', '#241300', '#ff9ec7', '#b3121f'];
  const fonts = ['800 64px Archivo, sans-serif', 'italic 600 68px Georgia, serif', '900 60px Impact, Archivo, sans-serif', '500 60px Georgia, serif'];
  SIGNS.forEach((s, i) => {
    const cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128, k = (i * 5 + (i >> 2)) % 8;
    x.fillStyle = bg[k]; x.fillRect(cx, cy, 512, 128); x.strokeStyle = fg[k]; x.lineWidth = 4; if (i % 3 === 0) x.strokeRect(cx + 9, cy + 9, 494, 110);
    x.fillStyle = fg[k]; x.font = fonts[(i * 7) % 4]; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, cx + 256, cy + 67, 460);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
