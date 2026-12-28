// THE EFFECT REGISTRY
// To add an effect, add one entry here. The editor panel, saving, presets, randomizing and shader building all read this list.
//
// stage   world    bends geometry in the vertex shader (reads o, writes p)
//         surface  paints onto the world using real depth and surface position (reads sp, wp, n, dist; writes suv or col)
//         screen   bends the finished picture (writes uv) or recolours it (writes col)
//         time     works on previous frames (reads prev, echo(), slowTex; writes col)
//         engine   handled in JavaScript (camera, time scale, shadows)
// uses    which optional controls make sense: d = direction, c = colour and palette, b = blend mode
//
// Every snippet can use: I intensity, t animated phase, S scale, F frequency, dir direction, seed random seed, C and D colour data.

export const CATEGORIES = [
  { id: 'geometry', name: 'Geometry' },
  { id: 'world', name: 'World bending' },
  { id: 'color', name: 'Color' },
  { id: 'motion', name: 'Motion' },
  { id: 'organic', name: 'Organic' },
  { id: 'space', name: 'Space' },
  { id: 'film', name: 'Filters' },
];

export const EFFECTS = [
  // ───────────── Geometry
  { id: 'fractal', cat: 'geometry', name: 'Fractal bloom', stage: 'surface', uses: 'cb', note: 'Nested glowing fractals on every surface', glsl: `
    vec2 p = sp * .16 / S, p0 = p; float a = 0.; vec3 k = vec3(0.);
    for (int i = 0; i < ITER; i++) {
      p = abs(fract(p * (1.25 + .35 * F)) - .5) * 1.3 * rot(.35 + .1 * sin(t * .2));
      float d = length(p) * exp(-length(fract(p0 * .25) - .5));
      d = abs(sin(d * 7. - t) / 7.); float g = pow(.012 / (d + .004 + px * .02), 1.15);
      k += pal(C, D, length(p0) * .15 + float(i) * .19 + t * .08) * g; a += g;
    }
    INK(k / max(a, .001), a * .55 * detail(.8 * S));` },
  { id: 'mandala', cat: 'geometry', name: 'Mandalas', stage: 'surface', uses: 'cb', note: 'Turning rosettes tiled over walls and roads', glsl: `
    float cell = 9. * S; vec2 q = sp / cell, id = floor(q); q = fract(q) - .5;
    float r = length(q) * 2., an = atan(q.y, q.x) + t * .12 * (mod(id.x + id.y, 2.) * 2. - 1.);
    float n = 6. + floor(F * 3.) * 2.; float pet = abs(fract(an / TAU * n) - .5) * 2.;
    float l = ln(fract(r * 5. * F - t * .25 + pet * .55) - .5, .09, px * 10. * F / cell)
            + ln(r - .55 - .22 * pet, .02, px * 2. / cell) + ln(r - .3 - .16 * (1. - pet), .02, px * 2. / cell);
    INK(pal(C, D, r * .8 + pet * .25 - t * .06), clamp(l, 0., 1.) * smoothstep(1.02, .92, r) * detail(1.2 * S));` },
  { id: 'sacred', cat: 'geometry', name: 'Sacred geometry', stage: 'surface', uses: 'cb', note: 'Interlocking circle lattice', glsl: `
    vec2 q = sp / (2.2 * S); q *= rot(t * .03); float d = 9., R = 1.;
    vec2 g = vec2(1., 1.7320508); vec2 a = mod(q, g) - g * .5, b = mod(q + g * .5, g) - g * .5;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 o2 = vec2(i, j) * g; d = min(d, min(abs(length(a - o2) - R), abs(length(b - o2) - R)));
    }
    float w = .5 + .5 * sin(length(q) * .7 * F - t * 1.4);
    INK(pal(C, D, w * .6 + length(q) * .04 + t * .05), (ln(d, .025 + .03 * w, px / (2.2 * S)) * (.35 + .65 * w)) * detail(.7 * S));` },
  { id: 'spirals', cat: 'geometry', name: 'Spirals', stage: 'surface', uses: 'cb', note: 'Logarithmic spirals winding forever', glsl: `
    float cell = 14. * S; vec2 q = fract(sp / cell) - .5; float r = length(q) + 1e-4, an = atan(q.y, q.x) / TAU;
    float s = fract(an * floor(1. + 2. * F) + log(r) * 1.6 * F - t * .25);
    float b = smoothstep(0., .08, s) * smoothstep(.55, .47, s);
    INK(pal(C, D, s + log(r) * .3 + t * .05), b * smoothstep(.5, .43, r) * smoothstep(px / cell * 2., px / cell * 12., r) * .85);` },
  { id: 'tessellate', cat: 'geometry', name: 'Tessellation', stage: 'surface', uses: 'cb', note: 'Hexagon tiles that shift and light up', glsl: `
    vec2 q = sp / (1.7 * S), g = vec2(1., 1.7320508); vec2 a = mod(q, g) - g * .5, b = mod(q - g * .5, g) - g * .5;
    vec2 h = dot(a, a) < dot(b, b) ? a : b, id = q - h; vec2 ah = abs(h);
    float e = .5 - max(ah.x, dot(ah, vec2(.5, .8660254))); float rn = hash21(id + seed);
    float wv = .5 + .5 * sin(t * 1.2 + rn * 6.3 * F + length(id) * .35 * F);
    float ring = ln(e - .22 * wv, .035, px / (1.7 * S)) + smoothstep(.03, .0, e);
    INK(pal(C, D, rn * .35 + wv * .5 + t * .04), (ring + .55 * wv * step(.22 * wv, e)) * detail(.6 * S));` },
  { id: 'recursion', cat: 'geometry', name: 'Infinite squares', stage: 'surface', uses: 'cb', note: 'Frames within frames, falling inward', glsl: `
    float cell = 8. * S; vec2 q = fract(sp / cell) - .5; float tw = .25 * sin(t * .3);
    float m = max(abs(q.x), abs(q.y)) * 2.; q *= rot(tw * log(m + .01)); m = max(abs(q.x), abs(q.y)) * 2. + 1e-4;
    float z = -log(m) * 2.2 * F + t * .5, f = fract(z);
    float aa = clamp(px / cell * 5. * F / m, 0., .5);
    float b = smoothstep(.0, aa + .05, f) * smoothstep(.45 + aa, .4, f);
    INK(pal(C, D, floor(z) * .13 + f * .2), b * (1. - aa * 1.6) * .9);` },
  { id: 'impossible', cat: 'geometry', name: 'Impossible cubes', stage: 'surface', uses: 'cb', note: 'Stacked cubes that flip inside out', glsl: `
    vec2 q = sp / (2.4 * S), g = vec2(1., 1.7320508); vec2 a = mod(q, g) - g * .5, b = mod(q - g * .5, g) - g * .5;
    vec2 h = dot(a, a) < dot(b, b) ? a : b, id = q - h;
    float flip = floor(t * .35 + hash21(id + seed) * 2.) ; float an = atan(h.y, h.x) / TAU + 1. / 12. + mod(flip, 2.) * .5;
    float face = mod(floor(an * 3. + 3.), 3.); vec2 u2 = h * rot(TAU * (face + .5) / 3.);
    float inner = ln(fract(length(h) * 4. * F - t * .3) - .5, .1, px * 4. * F / (2.4 * S)) * .4;
    float edge = smoothstep(.04, .0, abs(fract(an * 3.) - .5) - .47 + .02);
    INK(pal(C, D, face * .21 + flip * .07 + hash21(id) * .1) * (.35 + face * .4), (.75 + inner) * detail(.8 * S));` },
  { id: 'weave', cat: 'geometry', name: 'Woven lines', stage: 'surface', uses: 'dcb', note: 'Truchet ribbons threading through each other', glsl: `
    vec2 q = sp / (2.8 * S) + dir * t * .15, id = floor(q); vec2 f = fract(q) - .5;
    if (hash21(id + seed) > .5) f.x = -f.x;
    float s = f.x > -f.y ? 1. : -1.; vec2 c = f - .5 * s; float d = length(c) - .5;
    float bands = .5 + .5 * cos(d * 22. * F - t * 2.); float an = atan(c.y, c.x);
    INK(pal(C, D, d * 1.4 + an * .16 * s + t * .07), smoothstep(.24, .2, abs(d)) * bands * detail(.7 * S));` },
  { id: 'lattice', cat: 'geometry', name: 'Hyper lattice', stage: 'surface', uses: 'cb', note: 'A 3D grid that slices through the whole city', glsl: `
    vec3 q = wp / (6. * S) + vec3(0., t * .12, 0.); q.xz *= rot(t * .05); q.xy *= rot(.4 * sin(t * .07));
    vec3 g = abs(fract(q * F) - .5); float d = min(min(max(g.x, g.y), max(g.y, g.z)), max(g.x, g.z));
    float w = px * F / (6. * S);
    INK(pal(C, D, dot(floor(q * F), vec3(.13, .21, .17)) + t * .05), smoothstep(.07 + w, .02, d) + smoothstep(.47, .5, .5 - d) * .3);` },
  { id: 'kaleido', cat: 'geometry', name: 'Kaleidoscope', stage: 'screen', uses: '', note: 'Mirrors your whole view into wedges', glsl: `
    vec2 q = (uv - .5) * asp; float r = length(q), a = atan(q.y, q.x) + t * .12, n = 3. + floor(F * 3.);
    a = abs(mod(a, TAU / n) - PI / n) - t * .05; vec2 k = vec2(cos(a), sin(a)) * r / S / asp + .5;
    uv = mix(uv, mirror(k), smoothstep(0., 1., I));` },

  // ───────────── World bending
  { id: 'breathe', cat: 'world', name: 'Breathing buildings', stage: 'world', uses: '', note: 'Blocks swell and contract around you', glsl: `
    vec2 c = o.xz - 100. * floor(o.xz / 100. + .5); float hh = smoothstep(0., 14., o.y);
    p.xz += sin(c * TAU / 100.) * I * 5.5 * S * sin(t * 1.1 + o.y * .045 * F) * (.2 + hh) * far;` },
  { id: 'wallpulse', cat: 'world', name: 'Bulging walls', stage: 'world', uses: '', note: 'Walls push out and pull back in waves', glsl: `
    p.xz += I * 1.1 * S * far * smoothstep(.2, 5., o.y) * vec2(sin(o.z * .33 * F + o.y * .45 * F + t * 1.5), sin(o.x * .33 * F + o.y * .4 * F - t * 1.3));` },
  { id: 'ripple', cat: 'world', name: 'Rippling roads', stage: 'world', uses: '', note: 'Rings roll outward under the streets', glsl: `
    p.y += I * 1.2 * S * far * sin(dist * .28 * F - t * 2.6) * exp(-dist * .005);` },
  { id: 'liquid', cat: 'world', name: 'Liquid ground', stage: 'world', uses: 'd', note: 'The street moves like open water', glsl: `
    vec2 q = o.xz * F; float d1 = dot(q, dir), d2 = dot(q, vec2(-dir.y, dir.x));
    p.y += I * 1.5 * S * far * (sin(d1 * .13 - t * 1.4) + .6 * sin(d2 * .17 + t) + .5 * sin((d1 + d2) * .08 - t * .7));
    p.xz += dir * I * .8 * S * far * cos(d1 * .13 - t * 1.4);` },
  { id: 'stretch', cat: 'world', name: 'Stretching', stage: 'world', uses: '', note: 'Buildings and objects grow and squash', glsl: `
    p.y += o.y * I * S * .75 * far * sin(t * .8 + (o.x + o.z) * .035 * F);` },
  { id: 'twist', cat: 'world', name: 'Twisted towers', stage: 'world', uses: '', note: 'Towers corkscrew into impossible shapes', glsl: `
    vec2 c0 = 100. * floor(o.xz / 100. + .5), c = o.xz - c0; float in1 = smoothstep(49., 40., max(abs(c.x), abs(c.y)));
    float a = I * S * 1.3 * sin(o.y * .03 * F + t * .6) * smoothstep(1., 26., o.y) * far * in1;
    p.xz += rot(a) * c - c;` },
  { id: 'melt', cat: 'world', name: 'Melting', stage: 'world', uses: '', note: 'Everything sags and drips toward the street', glsl: `
    float nz = vnoise2(o.xz * .09 * F + seed), h = max(o.y, 0.), m = I * S * far * (.55 + .45 * sin(t * .4 + nz * 6.));
    p.y -= h * m * .5 * (.35 + nz);
    p.xz += m * 2.2 * smoothstep(0., 7., h) * vec2(sin(h * .28 * F + nz * 9. + t * .8), cos(h * .25 * F + nz * 7. - t * .7));` },
  { id: 'fold', cat: 'world', name: 'Folding city', stage: 'world', uses: 'd', note: 'The city curls up and over your head', glsl: `
    vec2 q = p.xz - uFocus.xz, ax = rot(t * .06) * dir; float d = dot(q, ax), s = sign(d), fl = 26.;
    float R = mix(1500., 130., pow(clamp(I, 0., 1.), .5)) * S, y = p.y - uFocus.y, th = min(max(abs(d) - fl, 0.) / R, 3.05);
    if (th > 0.) { float r = R - y; p.xz += ax * (s * (fl + r * sin(th)) - d); p.y = uFocus.y + R - r * cos(th); }` },
  { id: 'morph', cat: 'world', name: 'Morphing matter', stage: 'world', uses: '', note: 'Slow, lumpy deformation of all geometry', glsl: `
    vec3 q = o * .06 * F; p += I * 9. * S * far * (vec3(vnoise(q + t * .25), vnoise(q + 17. - t * .2), vnoise(q + 41. + t * .22)) - .5) * vec3(1., smoothstep(0., 6., o.y) + .35, 1.);` },
  { id: 'lean', cat: 'world', name: 'Leaning streets', stage: 'world', uses: 'd', note: 'Perspective tips over sideways', glsl: `
    p.xz += dir * o.y * I * S * .55 * far * sin(t * .5 + dist * .022 * F);` },
  { id: 'corridor', cat: 'world', name: 'Infinite corridor', stage: 'screen', uses: '', note: 'Your view becomes an endless hallway', glsl: `
    vec2 q = (uv - .5) * vec2(1., 1.) ; float m = max(abs(q.x), abs(q.y)) + 1e-3, z = .25 * F / m + t * .25;
    vec2 w = abs(q.x) > abs(q.y) ? vec2(z, q.y / m * .5 * S + .5) : vec2(q.x / m * .5 * S + .5, z);
    float k = smoothstep(0., 1., I * smoothstep(.02, .16, m)); uv = mix(uv, mirror(w), k);` },

  // ───────────── Color
  { id: 'vibrance', cat: 'color', name: 'Vivid color', stage: 'screen', uses: '', color: true, note: 'Pushes color far past normal', glsl: `
    float l = lum(col); vec3 v = l + (col - l) * (1. + I * 2.6 * S); float mx = max(max(v.r, v.g), v.b); v = v / max(1., mx);
    col = mix(max(v, 0.), pow(max(v, 0.), vec3(1. / (1. + .14 * I))), .6 + .4 * sin(t));` },
  { id: 'huecycle', cat: 'color', name: 'Color cycling', stage: 'screen', uses: '', color: true, note: 'Every hue rotates over time', glsl: `
    col = mix(col, hueRot(col, t * .5 + depth * .012 * F + length(uv - .5) * 2. * (S - .5)), min(I * 1.4, 1.));` },
  { id: 'rgbsplit', cat: 'color', name: 'RGB split', stage: 'screen', uses: 'd', note: 'Red, green and blue drift apart', glsl: `
    split += dir * I * .022 * S * (.7 + .3 * sin(t * 1.3 + uv.y * 8. * F));` },
  { id: 'aberration', cat: 'color', name: 'Chromatic aberration', stage: 'screen', uses: '', note: 'Lens fringes that grow toward the edges', glsl: `
    vec2 q = uv - .5; split += q * dot(q, q) * I * .22 * S * (.8 + .2 * sin(t + dot(q, q) * 20. * F));` },
  { id: 'rainbow', cat: 'color', name: 'Rainbow gradient', stage: 'surface', uses: 'dcb', note: 'Bands of color sweep through the streets', glsl: `
    float b = dot(wp.xz, dir) * .02 * F / S + wp.y * .03 * F / S - t * .25;
    INK(pal(C, D, b), .8);` },
  { id: 'gradientmap', cat: 'color', name: 'Palette remap', stage: 'screen', uses: 'c', color: true, note: 'Rebuilds the picture from your palette', glsl: `
    float l = lum(col); vec3 g = pal(C, D, l * .8 * F * S + t * .06); col = mix(col, g * (.25 + l * 1.1), I);` },
  { id: 'invert', cat: 'color', name: 'Inversion', stage: 'screen', uses: '', color: true, note: 'Flips light and dark in drifting regions', glsl: `
    float k = smoothstep(.0, .35, I * 1.35 - .35 + .35 * sin(length((uv - .5) * asp) * 9. * F / S - t)); col = mix(col, 1. - col, k * min(I * 2., 1.));` },
  { id: 'saturation', cat: 'color', name: 'Saturation tide', stage: 'screen', uses: '', color: true, note: 'Color drains away and floods back', glsl: `
    float w = sin(t * .8 + depth * .03 * F / S); float l = lum(col); col = clamp(mix(vec3(l), col, 1. + I * w * (w > 0. ? 1.8 : 1.)), 0., 1.);` },
  { id: 'zones', cat: 'color', name: 'Random color zones', stage: 'surface', uses: 'cb', note: 'Pieces of the city pick their own colors', glsl: `
    vec3 q = wp / (11. * S); float bd = 9., hh = 0.; vec3 b = floor(q);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 c = b + vec3(x, y, z); float h1 = hash31(c + seed), d = length(q - c - .5 - .4 * sin(t * .4 + 6.3 * vec3(h1, fract(h1 * 7.3), fract(h1 * 13.7)))); if (d < bd) { bd = d; hh = h1; } }
    INK(pal(C, D, hh * F + t * .05), .7);` },
  { id: 'outline', cat: 'color', name: 'Neon outlines', stage: 'surface', uses: 'cb', note: 'Glowing tube light on every edge', glsl: `
    vec2 e = uPx * (1. + S); vec3 a = wposAt(suv + vec2(e.x, 0.)), b = wposAt(suv - vec2(e.x, 0.)), c = wposAt(suv + vec2(0., e.y)), d = wposAt(suv - vec2(0., e.y));
    float th = dist * .012 + .03; float ed = abs(dot(a + b - 2. * wp, n)) + abs(dot(c + d - 2. * wp, n)); float g = smoothstep(th, th * 4., ed);
    float l1 = lum(tex(suv + vec2(e.x, 0.))) - lum(tex(suv - vec2(e.x, 0.))), l2 = lum(tex(suv + vec2(0., e.y))) - lum(tex(suv - vec2(0., e.y)));
    g = max(g, smoothstep(.18, .9, length(vec2(l1, l2)) / (lum0 + .12)) * .8) * (sky ? 0. : 1.);
    col *= 1. - .75 * min(I, 1.); col += pal(C, D, wp.y * .02 * F + dist * .01 * F - t * .2) * g * I * 2.6;` },
  { id: 'posterize', cat: 'color', name: 'Poster bands', stage: 'screen', uses: '', color: true, note: 'Smooth shading breaks into flat steps', glsl: `
    float n = max(2., mix(16., 3., min(I, 1.)) / S); vec3 q = floor(col * n + .5 + .3 * sin(t + uv.y * 20. * F)) / n; col = mix(col, q, min(I * 2., 1.));` },
  { id: 'halo', cat: 'color', name: 'Dream haze', stage: 'screen', uses: 'cb', color: true, note: 'Light spills softly out of bright places', glsl: `
    vec3 g = vec3(0.); for (int i = 0; i < 18; i++) { float a = float(i) * 2.399963, r = sqrt(float(i) + .5) * .016 * S; vec3 q = texture2D(tColor, mirror(uv + vec2(cos(a), sin(a)) * r / asp)).rgb; g += q * q; }
    g /= 18.; vec3 tn = mix(vec3(1.), pal(C, D, length(uv - .5) * F + t * .06) * 1.5, .6); col = lay(col, clamp(g * tn * 2.2, 0., 1.), min(I, 1.) * .8, D.w);` },
  { id: 'solarize', cat: 'color', name: 'Solarize', stage: 'screen', uses: '', color: true, note: 'Bright tones fold back on themselves', glsl: `
    vec3 q = .5 - .5 * cos(col * PI * (1. + F * 1.5) * S + vec3(0., .7, 1.4) * sin(t * .5) + .0); col = mix(col, q, I * .85);` },

  // ───────────── Motion
  { id: 'trails', cat: 'motion', name: 'Light trails', stage: 'time', uses: 'c', note: 'Moving things leave streaks behind', glsl: `
    float k = pow(mix(.72, .982, min(I, 1.)), uDt * 60. / max(S, .2)); vec3 h = tex(prev, uv).rgb * k;
    vec3 tn = mix(h, lum(h) * pal(C, D, lum(h) * F + t * .1) * 1.5, .35); col = max(col, tn);` },
  { id: 'ghost', cat: 'motion', name: 'Ghosting', stage: 'time', uses: 'd', note: 'A faint double floats beside the world', glsl: `
    vec2 w = dir * .035 * S * (1. + .4 * sin(t * F)); col = mix(col, (echo(1, uv + w) + echo(2, uv - w)) * .5, .55 * min(I, 1.));` },
  { id: 'afterimage', cat: 'motion', name: 'Afterimages', stage: 'time', uses: '', note: 'Opposite colors linger where you looked', glsl: `
    vec3 s = texture2D(slowTex, .5 + (uv - .5) / (1. + .05 * (S - 1.))).rgb; vec3 d = col - s; col = clamp(col + d * I * .9 * (1. + .25 * sin(t * F)), 0., 1.);` },
  { id: 'echoes', cat: 'motion', name: 'Motion echoes', stage: 'time', uses: 'cb', note: 'Tinted copies of the last second', glsl: `
    vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { float f = float(i); vec2 u2 = .5 + (uv - .5) * (1. - .018 * S * (f + 1.)); s = max(s, echo(i, u2) * pal(C, D, f * .23 * F + t * .1) * (1.3 - f * .22)); }
    col = lay(col, s, min(I, 1.) * .75, D.w);` },
  { id: 'stutter', cat: 'motion', name: 'Frame shards', stage: 'time', uses: '', note: 'Tiles of the view replay earlier frames', glsl: `
    vec2 g = floor(uv * vec2(8., 5.) * F / S); float h1 = hash21(g + floor(t * 1.2) + seed); if (h1 < I * .75) col = echo(int(h1 * 97.) % 4, uv);` },
  { id: 'slowmo', cat: 'motion', name: 'Slow motion', stage: 'time', uses: '', note: 'City time slows and smears together', glsl: `
    col = mix(col, tex(prev, uv).rgb, pow(min(I, 1.) * .9, uDt * 60. / max(S, .2)));` },
  { id: 'motionwarp', cat: 'motion', name: 'Motion warp', stage: 'screen', uses: '', note: 'Moving fast bends the edges of the world', glsl: `
    vec2 q = uv - .5; float r2 = dot(q, q); q *= 1. - I * S * r2 * 2.4 * uMove.z; q += uMove.xy * I * S * r2 * 1.6 * (1. + .3 * sin(atan(q.y, q.x) * 6. * F + t)); uv = q + .5;` },
  { id: 'radial', cat: 'motion', name: 'Radial distortion', stage: 'screen', uses: '', note: 'The view bulges and pinches like a lens', glsl: `
    vec2 q = (uv - .5) * asp; float r = length(q); q *= 1. + I * S * .55 * sin(t * .9 + r * 5. * F) * r; uv = q / asp + .5;` },
  { id: 'feedback', cat: 'motion', name: 'Camera feedback', stage: 'time', uses: 'dc', note: 'The picture films itself into a spiral', glsl: `
    vec2 q = (uv - .5) * asp; q *= rot(.018 * F * sin(t * .4) * 2.) * (1. - .022 * S); q -= dir * .004 * S; vec3 h = tex(prev, q / asp + .5).rgb;
    h = hueRot(h, .05 * F) * mix(vec3(1.), pal(C, D, t * .1 + length(q)) * 1.4, .18) * .985; float k = min(I, 1.) * .93 * smoothstep(.0, .25, length(q) + .12); col = mix(col, max(col * .55, h), k);` },

  // ───────────── Organic
  { id: 'breathetex', cat: 'organic', name: 'Breathing textures', stage: 'surface', uses: '', warp: true, note: 'Surface detail inhales and exhales', glsl: `
    float k = .55 * F / S; vec2 g = vec2(vnoise2(sp * k + t * .3), vnoise2(sp * k + 31. - t * .26)) - .5;
    suv += g * I * .05 * S * sin(t * .9 + vnoise2(sp * .1) * 6.) * min(1., 14. / dist) * near;` },
  { id: 'flow', cat: 'organic', name: 'Flowing surfaces', stage: 'surface', uses: 'd', warp: true, note: 'Materials stream across walls and roads', glsl: `
    float a = vnoise2(sp * .12 * F / S + seed) * TAU; vec2 fl = mix(vec2(cos(a), sin(a)), dir, .45); float ph = fract(t * .22 + vnoise2(sp * .4) * .5);
    suv += fl * (ph - .5) * I * .07 * S * smoothstep(0., .18, ph) * smoothstep(1., .82, ph) * min(1., 16. / dist) * near;` },
  { id: 'cells', cat: 'organic', name: 'Living cells', stage: 'surface', uses: 'cb', note: 'Membranes and nuclei crawl over surfaces', glsl: `
    vec2 q = sp / (1.6 * S), ip = floor(q), fp = fract(q); float d1 = 9., d2 = 9., id = 0.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j); float h1 = hash21(ip + g + seed); vec2 r = g + .5 + .42 * sin(t * .7 + TAU * vec2(h1, fract(h1 * 9.7))) - fp; float d = length(r);
      if (d < d1) { d2 = d1; d1 = d; id = h1; } else d2 = min(d2, d); }
    float mem = smoothstep(.14, .0, d2 - d1), nuc = smoothstep(.2, .1, d1) * .8, ring = .35 * (.5 + .5 * sin(d1 * 26. * F - t * 2.));
    INK(pal(C, D, id * .4 + d1 * .5 + t * .04), (mem + nuc + ring * (1. - mem)) * detail(.6 * S));` },
  { id: 'veins', cat: 'organic', name: 'Growing veins', stage: 'surface', uses: 'cb', note: 'Root-like threads pulse through the city', glsl: `
    vec2 q = sp * .22 / S; q += .9 * vec2(vnoise2(q * 1.3 + 5.), vnoise2(q * 1.3 + 19.)); float v = 0., am = 1.;
    for (int i = 0; i < 4; i++) { float n1 = abs(vnoise2(q + seed) * 2. - 1.); v = max(v, smoothstep(.13, .0, n1) * am); q = q * (1.7 + .3 * F) * rot(.7) + 3.; am *= .72; }
    float pu = .45 + .55 * pow(.5 + .5 * sin(length(sp) * .35 * F - t * 2.2), 2.);
    INK(pal(C, D, v * .4 + pu * .3 + t * .03), v * pu * detail(.5 * S));` },
  { id: 'pulse', cat: 'organic', name: 'Pulse waves', stage: 'surface', uses: 'cb', note: 'Rings of light race out from where you stand', glsl: `
    float r = length(wp - uFocus) + vnoise2(wp.xz * .2) * 3., w = fract(r * .022 * F / S - t * .28); float b = smoothstep(.72, .98, w) * smoothstep(1., .985, w);
    if (!sky) INK(pal(C, D, r * .008 + t * .06), b * 1.1);` },
  { id: 'biolum', cat: 'organic', name: 'Bioluminescence', stage: 'surface', uses: 'cb', note: 'Glowing spores and moss, strongest at night', glsl: `
    float m = 0., ho = 0.; vec2 q = sp / (.9 * S); for (int k = 0; k < 2; k++) { vec2 ip = floor(q), fp = fract(q) - .5; float h1 = hash21(ip + seed + float(k) * 7.); vec2 of = .3 * vec2(sin(h1 * 40.), cos(h1 * 71.));
      float tw = .5 + .5 * sin(t * 1.8 + h1 * 50.); float g = .012 / (dot(fp - of, fp - of) + .008) * tw * step(.45, h1) * smoothstep(.5, .25, length(fp)); m += g; ho += h1 * g; q = q * (1.6 + F * .4) + 11.; }
    float moss = smoothstep(.45, .8, vnoise2(sp * .35 * F / S + seed) * .6 + vnoise2(sp * 1.1 / S) * .4) * .5;
    if (!sky) { vec3 k = pal(C, D, ho / max(m, .01) * .6 + moss + t * .02); col = mix(col, col * .55, min(I, 1.) * .6); col += k * (m + moss) * I * mix(.35, 1.2, night) * detail(.4 * S); }` },
  { id: 'ooze', cat: 'organic', name: 'Liquid lens', stage: 'screen', uses: '', note: 'As if looking through moving water', glsl: `
    vec2 q = uv * asp * 3. * F; uv += I * .035 * S * vec2(sin(q.y * 2.1 + t * 1.2) + .5 * sin(q.y * 4.7 - q.x * 2. + t), cos(q.x * 1.9 - t) + .5 * cos(q.x * 4.3 + q.y * 2. - t * 1.3));` },
  { id: 'morphobj', cat: 'organic', name: 'Morphing objects', stage: 'world', uses: '', note: 'Cars, trees and people swell and shrink', glsl: `
    if (uLoose > 0.) { vec3 l = p - org; float h1 = hash21(floor(org.xz)); l *= 1. + I * S * .55 * far * vec3(sin(t * 1.3 + h1 * 30. + l.y * F), sin(t + h1 * 50.), cos(t * 1.1 + h1 * 20. + l.y * F)); p = org + l; }` },

  // ───────────── Space
  { id: 'depthpulse', cat: 'space', name: 'Depth breathing', stage: 'engine', uses: '', note: 'Distance itself stretches, like a dolly zoom' },
  { id: 'impshadow', cat: 'space', name: 'Impossible shadows', stage: 'world', uses: 'd', shadow: true, note: 'Shadows drift away from what casts them', glsl: `
    s.xz += I * 7. * S * (dir * sin(t * .6) + .5 * vec2(sin(s.z * .12 * F + t), cos(s.x * .12 * F - t)));` },
  { id: 'floating', cat: 'space', name: 'Floating objects', stage: 'world', uses: '', note: 'Loose things lift off and tumble', glsl: `
    if (uLoose > 0.) { float h1 = hash21(floor(org.xz) + seed), up = I * S * (2. + 9. * h1) * smoothstep(5., 30., dist) * (.75 + .25 * sin(t + h1 * 20.)); vec3 l = p - org; float a = min(up * .12, 1.) * sin(t * .5 * F + h1 * 30.);
      l.xy = rot(a) * l.xy; l.zy = rot(a * .7) * l.zy; p = org + l; p.y += up; }` },
  { id: 'horizon', cat: 'space', name: 'Warped horizon', stage: 'world', uses: '', note: 'The far city rises and falls like a wave', glsl: `
    float r = min(dist, 520.); p.y += I * S * .0009 * r * r * sin(atan(p.z - uFocus.z, p.x - uFocus.x) * floor(1. + F) + t * .5);` },
  { id: 'scale', cat: 'space', name: 'Giant and tiny', stage: 'world', uses: '', note: 'You grow to a giant, then shrink to an ant', glsl: `
    float k = exp(sin(t * .35 * F) * I * 1.1 * S); p = uFocus + (p - uFocus) * k;` },
  { id: 'tiles', cat: 'space', name: 'Infinite repetition', stage: 'screen', uses: 'd', note: 'The view repeats in a mirrored grid', glsl: `
    float n = 1. + (1. + floor(F * 1.5)) * smoothstep(0., 1., I); uv = mirror((uv - .5) * n / S + .5 + dir * t * .04 * min(I, 1.));` },
  { id: 'droste', cat: 'space', name: 'World inside world', stage: 'screen', uses: '', note: 'Falls endlessly into its own picture', glsl: `
    vec2 q = uv - .5; float a = I * .0; float m = max(abs(q.x), abs(q.y)) * 2. + 1e-4, k = log(2.6 * S + .4), s = -log(m) / k + t * .16;
    vec2 e = q / m * exp(-fract(s) * k * min(I, 1.)); q = mix(q, e, smoothstep(0., .8, I)); uv = q * rot(.12 * F * floor(s) * 0.) + .5;` },
  { id: 'swirl', cat: 'space', name: 'Swirl', stage: 'screen', uses: '', note: 'Space winds around the point you look at', glsl: `
    vec2 q = (uv - .5) * asp; float r = length(q); q = rot(I * 2.2 * sin(t * .5) * exp(-r * 3.2 * F / S)) * q; uv = q / asp + .5;` },
  { id: 'layers', cat: 'space', name: 'Depth contours', stage: 'surface', uses: 'cb', note: 'Distance shown as drifting contour lines', glsl: `
    float z = log(dist + 1.) * 5. * F / S - t * .5, l = ln(fract(z) - .5, .1, px * .5 * F); if (!sky) INK(pal(C, D, z * .12), l * .85 + .12);` },

  // ───────────── Filters
  { id: 'pixel', cat: 'film', name: 'Pixel art', stage: 'screen', uses: '', note: 'Chunky pixels, like an old console', glsl: `
    vec2 n = asp * mix(420., 60., min(I, 1.)) / S; uv = (floor(uv * n) + .5) / n;` },
  { id: 'vhs', cat: 'film', name: 'VHS tape', stage: 'screen', uses: '', color: true, note: 'Tracking lines, bleed and wobble', glsl: `
    float ln2 = floor(uv.y * 240. / S), tr = smoothstep(.985, 1., sin(uv.y * 3. * F - t * .9)), jt = (hash21(vec2(ln2, floor(t * 8.))) - .5) * (.0025 + .03 * tr) * I; vec3 a = texture2D(tColor, mirror(uv + vec2(jt, 0.))).rgb; float y = lum(a); vec3 ch = texture2D(tColor, mirror(uv + vec2(jt + .006 * I, 0.))).rgb; vec3 v = y + (ch - lum(ch)) * 1.25; v = mix(v, vec3(y), tr * .6) + (hash21(uv * 700. + fract(t)) - .5) * .12 + tr * .1; v *= .92 + .08 * sin(uv.y * 900.); col = mix(col, clamp(v * vec3(1.04, 1., .95) + .02, 0., 1.), min(I, 1.));` },
  { id: 'nightvis', cat: 'film', name: 'Night vision', stage: 'screen', uses: '', color: true, note: 'Green light amplification', glsl: `
    float l = pow(lum(col), .5) * 1.25 * S; l += (hash21(uv * 900. + fract(t * .7)) - .5) * .13; l *= .94 + .06 * sin(uv.y * 700. * F); vec2 q = (uv - .5) * asp; l *= smoothstep(.95, .45, length(q)); col = mix(col, clamp(vec3(.18, 1., .32) * l, 0., 1.), min(I * 1.5, 1.));` },
  { id: 'thermal', cat: 'film', name: 'Thermal', stage: 'screen', uses: '', color: true, note: 'Cold blues to white heat', glsl: `
    float l = clamp(pow(lum(col), .8) * 1.15 * S - depth * .0006, 0., 1.); vec3 h = l < .25 ? mix(vec3(.02, 0., .12), vec3(.25, 0., .55), l * 4.) : l < .5 ? mix(vec3(.25, 0., .55), vec3(.85, .12, .3), l * 4. - 1.) : l < .75 ? mix(vec3(.85, .12, .3), vec3(1., .7, .1), l * 4. - 2.) : mix(vec3(1., .7, .1), vec3(1., 1., .92), l * 4. - 3.); col = mix(col, h, min(I * 1.5, 1.));` },
  { id: 'comic', cat: 'film', name: 'Comic ink', stage: 'screen', uses: '', color: true, note: 'Black outlines and printed dots', glsl: `
    vec2 e = 1.4 * S / (900. * asp); float gx = lum(texture2D(tColor, uv + vec2(e.x, 0.)).rgb) - lum(texture2D(tColor, uv - vec2(e.x, 0.)).rgb), gy = lum(texture2D(tColor, uv + vec2(0., e.y)).rgb) - lum(texture2D(tColor, uv - vec2(0., e.y)).rgb); float ink = smoothstep(.07, .2, length(vec2(gx, gy))), l = lum(col); vec3 f = floor(col * 5. + .5) / 5.; f = mix(vec3(lum(f)), f, 1.5); vec2 dq = fract(rot(.6) * uv * asp * 130. * F) - .5; f *= mix(1., .72, smoothstep(.62, .3, l) * step(length(dq), .5 * sqrt(1. - l) * .8)); col = mix(col, clamp(f, 0., 1.) * (1. - ink), min(I * 1.4, 1.));` },
  { id: 'noir', cat: 'film', name: 'Film noir', stage: 'screen', uses: '', color: true, note: 'Hard black and white with grain', glsl: `
    float l = lum(col); l = smoothstep(.04, .82, l); l += (hash21(uv * 800. + fract(t)) - .5) * .11 * S; l *= 1. - .55 * smoothstep(.3, .9, length((uv - .5) * asp)); col = mix(col, vec3(l), min(I * 1.5, 1.));` },
];

export const EFFECT = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
export const byStage = (stage) => EFFECTS.filter((e) => e.stage === stage);

export const STYLES = ['Steady', 'Breathe', 'Pulse', 'Drift', 'Heartbeat', 'Music'];
export const BLENDS = ['Normal', 'Add', 'Screen', 'Multiply', 'Overlay', 'Difference', 'Soft light', 'Hue only'];

export const defaults = (id) => ({ on: false, intensity: 0.6, speed: 1, scale: 1, frequency: 1, direction: 0, colorA: '#ff2a7a', colorB: '#19e3ff', palette: 'spectrum', style: 0, blend: ['trails', 'echoes', 'halo'].includes(id) ? 2 : 0, wander: 0, seed: 0 });
export const RANGES = { intensity: [0, 1.5], speed: [0, 4], scale: [0.25, 4], frequency: [0.25, 4], direction: [0, 360], wander: [0, 1], style: [0, STYLES.length - 1], blend: [0, BLENDS.length - 1], seed: [0, 1000] };
