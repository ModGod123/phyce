export const COMMON = /* glsl */`
#ifndef PI
#define PI 3.141592653589793
#endif
#define TAU 6.283185307179586
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash31(i), hash31(i+vec3(1,0,0)), f.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), f.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise2(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= .5; } return s; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
`;

export const QUAD_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;

// Colour helpers shared by the surface, screen and time stages.
export const INKS = /* glsl */`
uniform sampler2D uPal;
#define PAL_ROWS __ROWS__
vec3 pal(vec4 C, vec4 D, float x){
  if (C.w < .5) { float k = .5 - .5 * cos(TAU * x); return mix(C.rgb, D.rgb, k); }
  vec3 c = texture2D(uPal, vec2(x, (C.w + .5) / float(PAL_ROWS))).rgb; 
#ifdef DISPLAY_SPACE
  return c; // the picture is already encoded for the screen here
#else
  return c * c;
#endif
}
vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(.57735); float ca = cos(a); return max(c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca), 0.); }
vec3 lay(vec3 b, vec3 k, float a, float mode){
  vec3 r;
  if (mode < .5) r = k;
  else if (mode < 1.5) r = b + k;
  else if (mode < 2.5) r = b + k - min(b, 1.) * min(k, 1.);
  else if (mode < 3.5) r = b * k * 1.6;
  else if (mode < 4.5) r = mix(2. * b * k, 1. - 2. * (1. - min(b, 1.)) * (1. - min(k, 1.)), step(.5, b));
  else if (mode < 5.5) r = abs(b - k);
  else if (mode < 6.5) r = mix(b * (.4 + k), sqrt(max(b, 0.)) * k + b * (1. - k), k);
  else { float l = lum(b), kl = max(lum(k), .02); r = k * l / kl; }
  return mix(b, max(r, 0.), a);
}
`;
