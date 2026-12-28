"""Turns the public-domain MakeHuman data in the npm package ara3d-data (CC0) into PHYCE's people and first-person arms.
Usage: python3 build.py <ara3d-data/package/assets> <work dir>, then: node pack.mjs <work dir> ../../public/people
Bodies are morphed, dressed, stood upright with their arms down, and reduced to 23 bones. Each person gets one texture sheet."""
import sys, json, gzip, struct, os, math
import numpy as np, cv2, rectpack
A, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
os.makedirs(OUT, exist_ok=True)
T = {'Uint32Array': np.uint32, 'Uint16Array': np.uint16, 'Float32Array': np.float32, 'Uint8Array': np.uint8}
def load(f):
    b = gzip.decompress(open(A + f, 'rb').read()); assert b[:4] == b'MHP1'; n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); base = (8 + n + 3) // 4 * 4
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], base + a['offset']) for a in h['arrays']}
CAT = json.load(open(A + 'catalog.json')); BM, B = load('base.pack'); TM, TT = load('targets.pack'); TT = {k: v for k, v in TT.items()}
P0 = B['positions'].reshape(-1, 3).astype(np.float64); NV = len(P0); BODY = 13380
find = lambda kind, id: next(o for o in CAT[kind] if o['id'] == id)
def target(P, name, w=1.0):
    s, c, k = TM['targets'][name]; i = np.cumsum(TT['idx'][s:s + c].astype(np.int64)); d = [np.cumsum((TT[a + 'hi'][s:s + c].astype(np.uint16) << 8 | TT[a + 'lo'][s:s + c]).astype(np.int16).astype(np.int64)) * k * w for a in 'xyz']
    for q in range(3): P[i, q] += d[q]

# ── Skeleton: MakeHuman's 163 bones, folded into ours
BN = {b['name']: k for k, b in enumerate(BM['bones'])}; PAR = [BN.get(b['parent'], -1) for b in BM['bones']]
MINE = ['hips', 'spine', 'chest', 'neck', 'head'] + [n + s for s in 'LR' for n in ['clav', 'arm', 'fore', 'hand', 'fingA', 'fingB', 'thigh', 'shin', 'foot']]
def mine(n):
    s = n[-1] if n[-2:] in ('.L', '.R') else ''; b = n[:-2] if s else n
    if b.startswith('finger'): f, k = b[6], b[8]; return ('hand' if f == '1' else 'fingA' if k == '1' else 'fingB') + s
    for p, m in [('metacarpal', 'hand'), ('wrist', 'hand'), ('lowerarm', 'fore'), ('upperarm', 'arm'), ('shoulder', 'clav'), ('clavicle', 'clav'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'foot')]:
        if b.startswith(p): return m + s
    if b in ('root', 'pelvis', 'spine05'): return 'hips'
    if b in ('spine04', 'spine03'): return 'spine'
    if b in ('spine02', 'spine01', 'breast'): return 'chest'
    return 'neck' if b.startswith('neck') else 'head'
MAP = np.array([MINE.index(mine(b['name'])) for b in BM['bones']])
HEADS = {'hips': 'root', 'spine': 'spine04', 'chest': 'spine02', 'neck': 'neck01', 'head': 'head'}
for s in 'LR':
    for m, h in [('clav', 'clavicle'), ('arm', 'upperarm01'), ('fore', 'lowerarm01'), ('hand', 'wrist'), ('fingA', 'finger3-1'), ('fingB', 'finger3-2'), ('thigh', 'upperleg01'), ('shin', 'lowerleg01'), ('foot', 'foot')]: HEADS[m + s] = h + '.' + s
W0 = np.zeros((NV, len(BM['bones'])), np.float32)
for v in range(NV): a, b = B['wOff'][v], B['wOff'][v + 1]; W0[v, B['wBone'][a:b]] = B['wVal'][a:b]
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-6)

def between(a, b):  # smallest rotation taking a onto b
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v, c = np.cross(a, b), a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def spin(ax, t): ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
def stand(P):
    """Moves every bone from MakeHuman's A-pose to standing upright: arms hanging, palms in, legs straight. Returns bone matrices."""
    hd = {b['name']: P[BM['joints'][b['head']]].mean(0) for b in BM['bones']}; R, X = {}, {}; order = []
    def walk(k): order.append(k); [walk(j) for j in range(len(PAR)) if PAR[j] == k]
    walk(PAR.index(-1)); turn = {}
    for s, g in (('L', 1), ('R', -1)):
        d = lambda a, b: hd[b + s] - hd[a + s]
        up = between(d('upperarm01.', 'lowerarm01.'), np.array([g * .10, -1, -.02])); fo = between(up @ d('lowerarm01.', 'wrist.'), np.array([g * .03, -1, .10])) @ up; ha = between(fo @ d('wrist.', 'finger3-1.'), np.array([-g * .02, -1, .12])) @ fo
        # Palm direction after those turns; twist the forearm until it faces the thigh.
        n = ha @ np.cross(d('finger2-1.', 'wrist.'), d('finger5-1.', 'wrist.')) * g; n[1] = 0; want = np.array([g, 0, .3]); t = math.atan2(np.cross(n, want)[1], n @ want); t = math.atan2(math.sin(t), math.cos(t)); turn[s] = t
        Y = np.array([0, 1., 0]); th = between(d('upperleg01.', 'lowerleg01.'), np.array([g * .035, -1, .0])); sh = between(th @ d('lowerleg01.', 'foot.'), np.array([g * .02, -1, -.06])) @ th
        turn['m' + s] = {'upperarm01.': spin(Y, t * .12) @ up, 'upperarm02.': spin(Y, t * .25) @ up, 'lowerarm01.': spin(Y, t * .45) @ fo, 'lowerarm02.': spin(Y, t * .75) @ fo, 'wrist.': spin(Y, t) @ ha, 'upperleg01.': th, 'upperleg02.': th, 'lowerleg01.': sh, 'lowerleg02.': sh, 'foot.': spin(Y, -g * .12)}
    for k in order:
        n = BM['bones'][k]['name']; p = PAR[k]; pn = BM['bones'][p]['name'] if p >= 0 else None; s = n[-1]; m = turn.get('m' + s, {}).get(n[:-1]) if n[-2:] in ('.L', '.R') else None
        R[n] = m if m is not None else (R[pn] if pn else np.eye(3)); X[n] = hd[n] if pn is None else R[pn] @ (hd[n] - hd[pn]) + X[pn]
    M = np.zeros((len(PAR), 3, 4)); 
    for n, k in BN.items(): M[k, :, :3] = R[n]; M[k, :, 3] = X[n] - R[n] @ hd[n]
    return M, X
def skin(P, W, M): return np.einsum('vb,bij,vj->vi', W, M[:, :, :3], P, optimize=True) + W @ M[:, :, 3]

def quads(verts, uvs, sizes=None):
    t, u = [], []; k = 0
    if sizes is None: sizes = np.full(len(verts) // 4, 4)
    for n in map(int, sizes):
        v = verts[k:k + n]; w = uvs[k:k + n]; k += n; n = n if n < 4 or v[3] != v[0] else 3
        for j in range(1, n - 1): t.append((v[0], v[j], v[j + 1])); u.append((w[0], w[j], w[j + 1]))
    return np.array(t, np.int64), np.array(u, np.int64)
FV, FU = B['faceVerts'].reshape(-1, 4), B['faceUVs'].reshape(-1, 4)
SK = [k for k in range(len(FV)) if (B['regions'][FV[k]] != 255).all()]
def fan(fv, fu):
    t, u = [], []
    for v, w in zip(fv, fu):
        n = 3 if v[3] == v[0] or v[3] >= NV else 4
        for j in range(1, n - 1): t.append((v[0], v[j], v[j + 1])); u.append((w[0], w[j], w[j + 1]))
    return np.array(t, np.int64), np.array(u, np.int64)
BT, BU = fan(FV[SK], FU[SK]); BUV = B['uvs'].reshape(-1, 2)
class Part:  # triangles with their own positions, uvs, weights and picture
    def __init__(s, pos, w, tri, tuv, uv, img, kind, dens, nrm=None, posed=False): s.posed = posed; s.pos, s.w, s.tri, s.tuv, s.uv, s.img, s.kind, s.dens, s.nrm = pos, w, tri, tuv, uv, img, kind, dens, nrm
def tex(name): im = cv2.imread(A + 'textures/' + name, cv2.IMREAD_UNCHANGED); assert im is not None, name; return cv2.cvtColor(im, cv2.COLOR_BGR2BGRA) if im.shape[2] == 3 else im
def fit(o, P, kind, dens, img=None):
    m, a = load(o['file']); r, w, d = a['refs'].reshape(-1, 3), a['weights'].reshape(-1, 3), a['offsets'].reshape(-1, 3); sc = np.array([abs(P[i][q] - P[j][q]) / den for q, (i, j, den) in enumerate(m['scale'])])
    pos = np.einsum('vk,vkc->vc', w, P[r]) + d * sc; ww = np.maximum(np.einsum('vk,vkb->vb', w, W0[r]), 0); ww /= np.maximum(ww.sum(1, keepdims=True), 1e-6); t, u = quads(a['faceVerts'], a['faceUVs'], a['faceSizes']); mt = o['material']
    n = tex(mt['normal']) if mt.get('normal') and kind == 1 else None; return Part(pos, ww, t, u, a['uvs'].reshape(-1, 2), img if img is not None else tex(mt['diffuse']), kind, dens, n), a['deleteVerts']

# Cloth the game may dye any color: turned grey, marked with alpha 160. Boxes are in 420ths of the picture; 'fix' paints clean cloth over a printed logo.
DYE = {'male_casualsuit04': dict(at=[(0, 0, 420, 166)], fix=[(204, 38, 268, 102, 0, 54)]), 'male_casualsuit02': dict(at=[(0, 0, 420, 168), (298, 0, 420, 170), (316, 250, 420, 420)], fix=[(204, 38, 268, 104, 0, 54)]), 'male_casualsuit06': dict(at=[(0, 0, 420, 178)], fix=[(180, 42, 275, 96, 0, 55), (78, 40, 130, 80, 0, 45)]),
  'female_casualsuit01': dict(at=[(0, 0, 420, 170), (304, 236, 420, 420)], fix=[(294, 60, 372, 134, -74, 0)]), 'female_casualsuit02': dict(at=[(0, 0, 420, 170), (306, 238, 420, 420)], fix=[(294, 60, 372, 134, -74, 0)]), 'female_sportsuit01': dict(at=[(0, 0, 420, 176), (302, 238, 420, 420)]), 'male_worksuit01': dict(at=[(0, 0, 420, 420)], blue=True), 'toigo_halter_dress_midi': dict(at=[(0, 0, 420, 420)]), 'male_casualsuit03': dict(at=[]), 'male_casualsuit01': dict(at=[(0, 0, 150, 420), (285, 84, 420, 420)])}
def dress(im, id):
    r = DYE.get(id); im = im.copy(); im[..., 3] = 255
    if not r: return im
    k = im.shape[0] / 420
    for x0, y0, x1, y1, dx, dy in r.get('fix', []):
        X0, Y0, X1, Y1, DX, DY = [int(v * k) for v in (x0, y0, x1, y1, dx, dy)]; m = np.zeros((Y1 - Y0, X1 - X0), np.float32); e = int(6 * k); m[e:-e, e:-e] = 1; m = cv2.GaussianBlur(m, (0, 0), e / 2)[..., None]; im[Y0:Y1, X0:X1, :3] = im[Y0:Y1, X0:X1, :3] * (1 - m) + im[Y0 + DY:Y1 + DY, X0 + DX:X1 + DX, :3] * m
    for x0, y0, x1, y1 in r['at']:
        s = (slice(int(y0 * k), int(y1 * k)), slice(int(x0 * k), int(x1 * k))); q = im[s]; lum = q[..., :3].astype(np.float32) @ np.array([.2, .5, .3], np.float32); hsv = cv2.cvtColor(q[..., :3], cv2.COLOR_BGR2HSV); f = (q[..., 3] == 255) & ((hsv[..., 0] > 95) & (hsv[..., 0] < 125) & (hsv[..., 1] > 60) if r.get('blue') else np.ones(lum.shape, bool)); deep = f & (hsv[..., 1] > 110) & (hsv[..., 0] > 60); mid = max(12., np.median(lum[deep if deep.mean() > .08 else f])); g = np.clip(lum / mid * 150, 0, 255); orange = (hsv[..., 0] < 22) & (hsv[..., 1] > 130) & (id != 'toigo_halter_dress_midi'); g = np.where(orange, 215, g)
        for c in range(3): q[..., c] = np.where(f, g, q[..., c])
        q[..., 3] = np.where(f, 160, q[..., 3])
    return im
def normals(pos, tri):
    n = np.zeros_like(pos); f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    for k in range(3): np.add.at(n, tri[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def islands(p):
    par = np.arange(len(p.uv))
    def root(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in p.tuv: a, b, c = map(root, t); par[b] = a; par[root(c)] = a
    r = np.array([root(t[0]) for t in p.tuv]); box = {}
    for i in np.unique(r): u = p.uv[p.tuv[r == i].ravel()]; box[i] = [u.min(0), u.max(0), {i}]
    L = list(box.values()); go = True
    while go:  # overlapping islands share one patch
        go = False
        for i in range(len(L)):
            for j in range(i + 1, len(L)):
                if (L[i][0] < L[j][1]).all() and (L[j][0] < L[i][1]).all(): L[i] = [np.minimum(L[i][0], L[j][0]), np.maximum(L[i][1], L[j][1]), L[i][2] | L[j][2]]; del L[j]; go = True; break
            if go: break
    out = []
    for lo, hi, ids in L:
        f = np.isin(r, list(ids))
        if p.kind == 0: c = p.uv[p.tuv[f]].mean(1); H, W = p.img.shape[:2]; c = np.median(p.img[np.clip(((1 - c[:, 1]) * H).astype(int), 0, H - 1), np.clip((c[:, 0] * W).astype(int), 0, W - 1)], 0); 
        if p.kind == 0 and c[2] > 1.75 * c[1] and c[2] > 165 and len(L) > 1: p.hide = getattr(p, 'hide', np.zeros(len(p.tri), bool)) | f; continue
        q = p.pos[p.tri[f]]; a3 = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1).sum(); q = p.uv[p.tuv[f]]; e, g = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; a2 = abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]).sum(); out.append((lo, hi, f, min(6., math.sqrt(a3 / max(a2, 1e-7))) * p.dens))
    return out
def atlas(parts, S=1024, pad=3):
    R = []
    for p in parts:
        islands(p)
        if hasattr(p, 'hide'): p.tri, p.tuv = p.tri[~p.hide], p.tuv[~p.hide]; del p.hide
    parts[:] = [p for p in parts if len(p.tri)]
    for k, p in enumerate(parts):
        for lo, hi, f, d in islands(p): R.append([k, lo, hi, f, (hi - lo) * d])
    def shelf(s):
        z = [[int(math.ceil(v * s)) + 2 * pad for v in r[4]] for r in R]
        if max(map(max, z)) > S or sum(w * h for w, h in z) > S * S: return None
        k = rectpack.newPacker(rotation=False, pack_algo=rectpack.MaxRectsBssf); [k.add_rect(w, h, i) for i, (w, h) in enumerate(z)]; k.add_bin(S, S); k.pack(); g = {r[5]: r[1:5] for r in k.rect_list()}
        return [g[i] for i in range(len(R))] if len(g) == len(R) else None
    lo, hi = 1, 4000
    for _ in range(18): m = (lo + hi) / 2; lo, hi = (m, hi) if shelf(m) else (lo, m)
    at = shelf(lo); im = np.zeros((S, S, 4), np.uint8); nm = np.full((S, S, 3), (255, 128, 128), np.uint8); 
    for p in parts: p.auv = np.zeros((len(p.tri), 3, 2))
    for (k, l, h, f, sz), (x, y, w, q) in zip(R, at):
        p = parts[k]; sx, sy = (w - 2 * pad) / max(h[0] - l[0], 1e-6), (q - 2 * pad) / max(h[1] - l[1], 1e-6)
        for src, dst in ((p.img, im), (p.nrm, nm)):
            if src is None: continue
            H, Wd = src.shape[:2]; g = max(1, Wd / sx); s2 = cv2.GaussianBlur(src, (0, 0), (g - 1) * .45) if g > 1.4 else src
            mx, my = np.meshgrid((l[0] + (np.arange(w) - pad + .5) / sx) * Wd - .5, (1 - (h[1] - (np.arange(q) - pad + .5) / sy)) * H - .5); r = cv2.remap(s2, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); dst[y:y + q, x:x + w] = r if dst is im else r[..., :3]
        p.auv[f, :, 0] = (x + pad + (p.uv[p.tuv[f]][..., 0] - l[0]) * sx) / S; p.auv[f, :, 1] = (y + pad + (h[1] - p.uv[p.tuv[f]][..., 1]) * sy) / S
    return im, nm, lo
def merge(parts, M, floor):
    """One vertex buffer in game space: metres, forward -z."""
    V = {k: [] for k in ('pos', 'nrm', 'uv', 'w', 'part')}; I = []; base = 0
    for p in parts:
        q = p.pos if p.posed else skin(p.pos, p.w, M); n = normals(q, p.tri); key = np.round(np.concatenate([p.tri.reshape(-1, 1), p.auv.reshape(-1, 2) * 16384], 1)).astype(np.int64); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = u[:, 0]
        g = np.stack([-q[:, 0], q[:, 1] - floor, -q[:, 2]], 1) * .1; gn = n * [-1, 1, -1]; w = np.zeros((len(v), len(MINE)), np.float32); np.add.at(w.T, MAP, p.w[v].T)
        V['pos'].append(g[v]); V['nrm'].append(gn[v]); V['uv'].append(p.auv.reshape(-1, 2)[first]); V['w'].append(w); V['part'].append(np.full(len(v), p.kind)); t = inv.reshape(-1, 3) + base; I.append((t, p)); base += len(v)
    return {k: np.concatenate(v) for k, v in V.items()}, I
def save(name, V, I, meta, lods):
    w = V['w'].copy(); keep = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, keep, 1); ww /= ww.sum(1, keepdims=True); d = OUT + name; os.makedirs(d, exist_ok=True)
    np.concatenate([V['pos'], V['nrm'], V['uv'], V['part'][:, None], keep, ww], 1).astype(np.float32).tofile(d + '/v.bin'); parts = []; off = 0; idx = []
    for t, p in I: idx.append(t); parts.append({'kind': p.kind, 'first': off, 'count': int(t.size), 'keep': getattr(p, 'keep', 1)}); off += int(t.size)
    np.concatenate(idx).astype(np.uint32).tofile(d + '/i.bin'); json.dump({**meta, 'parts': parts, 'lods': lods}, open(d + '/m.json', 'w'))

# ── The cast.  kinds: 0 skin, 1 clothes, 2 shoes, 3 hair, 4 eyes
# Natural hair colors (RGB) laid over the grey 'dye' version of each hair picture, and a resting expression for every face.
TINT = {'m1': (92, 66, 46), 'm2': (30, 26, 25), 'm3': (34, 30, 30), 'm4': (150, 146, 140), 'm5': (38, 32, 30), 'm6': (188, 184, 178), 'm7': (40, 35, 34), 'f1': (128, 90, 58), 'f2': (44, 33, 28), 'f3': (36, 32, 34), 'f4': (176, 142, 98), 'f5': (52, 36, 30), 'p1': (78, 56, 40), 'c1': (112, 82, 54), 'c2': (36, 30, 28), 'g2': (120, 62, 36), 'g3': (34, 30, 30)}
MOOD = {'m1': (.5, .25), 'm2': (.6, .2), 'm3': (.35, .3), 'm4': (.3, .1), 'm5': (.45, .25), 'm6': (.55, .35), 'm7': (.25, .15), 'f1': (.6, .3), 'f2': (.7, .3), 'f3': (.3, .2), 'f4': (.45, .25), 'f5': (.55, .3), 'p1': (.35, .15), 'wizard': (.6, .4), 'g1': (.1, -.2), 'g2': (.05, -.25), 'g3': (.1, -.2), 'c1': (.15, 0), 'c2': (.3, .1)}
def strands(o, name):
    f = A + 'textures/' + o['material']['diffuse'].rsplit('.', 1)[0] + '_dye.png'
    if name not in TINT or not os.path.exists(f): return None
    im = tex(os.path.basename(f)); lum = im[..., :3].astype(np.float32).mean(2) / 205
    for c in range(3): im[..., c] = np.clip(TINT[name][2 - c] * lum ** 1.5 * 1.12, 0, 255)
    return im
def melt(im, skin, lo=.06, k=1.):
    """Fades hair into the skin color at its edges, so brows, lashes and short hairlines have no hard cut-out border."""
    a = im[..., 3].astype(np.float32) / 255; t = np.clip((a - lo) / (.75 - lo), 0, 1)[..., None] * k; im = im.copy(); im[..., :3] = im[..., :3] * t + np.array(skin, np.float32) * (1 - t); im[..., 3] = np.where(a > lo, 255, 0); return im
def person(name, sex, race, age, outfit, shoes, hair, brow, eye='brown', muscle='average', weight='average', extra=()):
    P = P0.copy(); macro = 'young' if age != 'old' else 'old'; target(P, f'macrodetails/{race}-{sex}-{macro}'); target(P, f'macrodetails/universal-{sex}-{macro}-{muscle}muscle-{weight}weight')
    if age == 'middleage': target(P, f'macrodetails/{race}-{sex}-young', -.45); target(P, f'macrodetails/{race}-{sex}-old', .45)
    for t, w in extra: target(P, t, w)
    smile, lift = MOOD.get(name, (.25, .1)); U = f'expression/units/{race}/'; target(P, U + 'mouth-corner-puller', smile * .55); [target(P, U + f'eyebrows-{d}-{"up" if lift > 0 else "down"}', abs(lift)) for d in ('left', 'right')]; [target(P, U + f'eye-{d}-slit', smile * .3) for d in ('left', 'right')]
    parts, gone = [], set(); img = tex(f'skin_{age}_{race}_{sex}.jpg'); 
    if race == 'african': img = img.copy(); img[..., :3] = np.clip(255 * (img[..., :3] / 255.) ** .8 * 1.08, 0, 255)
    brow_uv = BUV[BU[MAP[W0[BT[:, 0]].argmax(1)] == MINE.index('head')]].mean(1); H_, W_ = img.shape[:2]; face = img[np.clip(((1 - brow_uv[:, 1]) * H_).astype(int), 0, H_ - 1), np.clip((brow_uv[:, 0] * W_).astype(int), 0, W_ - 1), :3]; tone = np.median(face, 0) * .95
    for kind, id, dens, k in [('outfits', outfit, 1.0, 1), ('shoes', shoes, .8, 2), ('hair', hair, .62, 3)]:
        if not id: continue
        o = find(kind, id); pic = dress(tex(o['material']['diffuse']), id) if k == 1 else strands(o, name) if k == 3 else None; pic = melt(tex(o['material']['diffuse']) if pic is None else pic, tone, .22) if k == 3 and id in ('short02', 'short03', 'short04') else pic; q, d = fit(o, P, k, dens, pic); parts.append(q); gone |= set(d.tolist()) if k != 3 else set()
    for e in [find('eyebrows', brow), find('eyelashes', 'eyelashes01' if sex == 'male' else 'eyelashes02')]: parts.append(fit(e, P, 3, 1.4, melt(tex(e['material']['diffuse']), tone, .1, .85 if e['id'].startswith('eyebrow') else .7))[0])
    parts.append(fit({'file': 'proxies/eyes_low-poly.pack', 'material': find('eyes', eye)['material']}, P, 4, 1.2)[0])
    hide = np.isin(BT, list(gone)).all(1) if gone else np.zeros(len(BT), bool); f = ~hide; head = np.isin(MAP[W0[BT[:, 0]].argmax(1)], [MINE.index('head')])
    hands = np.isin(MAP[W0[BT[:, 0]].argmax(1)], [MINE.index(n + s) for n in ('hand', 'fingA', 'fingB') for s in 'LR']); pass
    for sel, dens in ((head, 1.9), (hands, 1.5), (~head & ~hands, .9)):
        if (f & sel).any(): q = Part(P, W0, BT[f & sel], BU[f & sel], BUV, img, 0, dens); parts.append(q)
    return P, parts
def finish(name, P, parts, lods, meta={}):
    M, X = stand(P); im, nm, s = atlas(parts); low = min((p.pos if p.posed else skin(p.pos, p.w, M))[np.unique(p.tri), 1].min() for p in parts); V, I = merge(parts, M, low); J = {m: [float(-X[h][0] * .1), float((X[h][1] - low) * .1), float(-X[h][2] * .1)] for m, h in HEADS.items()}
    save(name, V, I, {'joints': [J[m] for m in MINE], 'bones': MINE, 'height': float(V['pos'][:, 1].max()), **meta}, lods); cv2.imwrite(OUT + name + '/c.png', im); cv2.imwrite(OUT + name + '/n.png', cv2.resize(nm, (512, 512), interpolation=cv2.INTER_AREA)); print(name, len(V['pos']), 'verts', sum(i[0].shape[0] for i in I), 'tris', 'texels/unit', round(s), 'height %.2f' % V['pos'][:, 1].max(), flush=True)
LODS = [7400, 2600, 700]
CAST = [ # name, sex, race, age, outfit, shoes, hair, brows, eyes, muscle, weight
 ('m1', 'male', 'caucasian', 'young', 'male_casualsuit04', 'shoes01', 'short04', 'eyebrow001', 'blue'),
 ('m2', 'male', 'african', 'young', 'male_casualsuit06', 'shoes02', 'short03', 'eyebrow006', 'darkbrown', 'max'),
 ('m3', 'male', 'asian', 'young', 'male_casualsuit02', 'shoes04', 'short02', 'eyebrow005', 'brown'),
 ('m4', 'male', 'caucasian', 'middleage', 'male_elegantsuit01', 'shoes06', 'short01', 'eyebrow008', 'grey', 'average', 'max'),
 ('m5', 'male', 'african', 'middleage', 'male_worksuit01', 'shoes03', 'afro01', 'eyebrow007', 'brown'),
 ('m6', 'male', 'caucasian', 'old', 'male_casualsuit03', 'shoes05', 'short02', 'eyebrow009', 'lightblue', 'min'),
 ('m7', 'male', 'asian', 'middleage', 'male_casualsuit05', 'shoes02', 'short04', 'eyebrow004', 'darkbrown', 'average', 'max'),
 ('f1', 'female', 'caucasian', 'young', 'female_casualsuit01', 'shoes04', 'ponytail01', 'eyebrow010', 'green'),
 ('f2', 'female', 'african', 'young', 'female_casualsuit02', 'shoes01', 'afro01', 'eyebrow011', 'brown'),
 ('f3', 'female', 'asian', 'young', 'female_sportsuit01', 'shoes02', 'bob02', 'eyebrow012', 'darkbrown', 'max'),
 ('f4', 'female', 'caucasian', 'middleage', 'female_elegantsuit01', 'shoes05', 'toigo_inverted_bob', 'eyebrow010', 'brownlight', 'average', 'max'),
 ('f5', 'female', 'african', 'middleage', 'toigo_halter_dress_midi', 'shoes06', 'bob01', 'eyebrow011', 'brown')]

# ── The wizard: an old man in a robe, mantle, hat and beard made here, over his own head and hands.
def bones(**k): w = np.zeros(len(BM['bones']), np.float32); [w.__setitem__(BN[HEADS[n]], v) for n, v in k.items()]; return w
def sheet(rows, uv0, uv1, weight, closed=True):
    """A grid of rings -> positions, uvs, weights, triangles."""
    n, m = len(rows), len(rows[0]); pos = np.array(rows).reshape(-1, 3); vv, uu = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij'); uv = np.stack([uv0[0] + (uv1[0] - uv0[0]) * uu, 1 - (uv0[1] + (uv1[1] - uv0[1]) * vv)], -1).reshape(-1, 2); t = []
    for i in range(n - 1):
        for j in range(m - 1): a = i * m + j; t += [(a, a + 1, a + m), (a + 1, a + m + 1, a + m)]
    return pos, uv, np.array([weight(p) for p in pos], np.float32), np.array(t)
def cloth():  # 1024 sheet: robe on the left, sleeves and mantle on the right, hat below, beard strands bottom right
    S = 1024; r = np.random.default_rng(5); base = np.full((S, S), 150., np.float32); base += cv2.GaussianBlur(r.normal(0, 60, (S, S)).astype(np.float32), (0, 0), 1.1) * .5 + cv2.GaussianBlur(r.normal(0, 60, (S, S)).astype(np.float32), (0, 0), 14) * 1.5; y, x = np.mgrid[0:S, 0:S].astype(np.float32); base += 5 * np.sin(x * 1.6) * np.sin(y * 1.6)
    fold = lambda x0, x1, n, a: a * np.sin((x - x0) / (x1 - x0) * n * 2 * math.pi + np.sin(y / 90) * .5) * ((x >= x0) & (x < x1)); base += fold(0, 600, 13, 15) * np.clip(y / 900, .15, 1) + fold(620, 1024, 7, 10) * (y < 560); im = np.dstack([base] * 3 + [np.full((S, S), 160., np.float32)]); gold = np.array([60, 160, 214, 255.])
    def star(cx, cy, R, k=5, rot=0.):
        a = np.arange(2 * k) * math.pi / k + rot; q = np.stack([cx + np.where(np.arange(2 * k) % 2, .42, 1) * R * np.sin(a), cy - np.where(np.arange(2 * k) % 2, .42, 1) * R * np.cos(a)], 1); m = np.zeros((S, S), np.uint8); cv2.fillPoly(m, [np.round(q * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); f = (m / 255.)[..., None]; im[:] = im * (1 - f) + (gold * [1, 1, 1, 1] + (base[..., None] - 150) * [.5, .5, .5, 0]) * f
    def moon(cx, cy, R):
        m = np.zeros((S, S), np.uint8); cv2.circle(m, (cx, cy), R, 255, -1, cv2.LINE_AA); cv2.circle(m, (cx + R // 2, cy - R // 4), int(R * .82), 0, -1, cv2.LINE_AA); f = (m / 255.)[..., None]; im[:] = im * (1 - f) + gold * f
    for k in range(46): star(r.integers(20, 590), r.integers(150, 830), r.uniform(6, 17), 5 if k % 3 else 4, r.uniform(0, 1))
    for q in [(110, 420), (330, 610), (500, 330), (250, 250), (60, 720), (440, 760)]: moon(*q, 24)
    for k in range(20): star(r.integers(630, 1010), r.integers(30, 540), r.uniform(5, 12), 5, r.uniform(0, 1))
    for k in range(16): star(r.integers(20, 590), r.integers(880, 1005), r.uniform(5, 11), 5, r.uniform(0, 1))
    def band(x0, x1, y0, y1): im[y0:y1, x0:x1] = gold + (base[y0:y1, x0:x1, None] - 150) * [.9, .9, .9, 0]; im[y0 + (y1 - y0) // 2 - 2:y0 + (y1 - y0) // 2 + 2, x0:x1, :3] *= .55
    band(0, 600, 808, 838); band(0, 600, 0, 14); band(620, 1024, 340, 360); band(620, 1024, 536, 560); band(0, 600, 852, 872)
    hx0, hy0 = 620, 580; q = np.zeros((444, 404, 4), np.float32); st = cv2.GaussianBlur(r.normal(0, 1, (444, 404)).astype(np.float32), (0, 0), sigmaX=1.3, sigmaY=34); st /= st.std(); q[..., :3] = np.clip(205 + st[..., None] * 26 - np.linspace(0, 18, 444)[:, None, None], 90, 250) * [.97, .985, 1]; edge = np.linspace(0, 1, 444)[:, None]; q[..., 3] = 255 * np.clip((1.25 - edge) * 3.2 + st * .9 - .6, 0, 1); im[hy0:, hx0:] = q; return np.clip(im, 0, 255).astype(np.uint8)
def wizard():
    P, parts = person('wizard', 'male', 'caucasian', 'old', None, 'shoes06', None, 'eyebrow009', 'ice'); M, X = stand(P); Q = skin(P, W0, M); J = {m: X[h] for m, h in HEADS.items()}; img = cloth(); b = MAP[W0.argmax(1)]; arm = [MINE.index(n + s) for n in ('arm', 'fore', 'hand', 'fingA', 'fingB') for s in 'LR']; torso = Q[:BODY][~np.isin(b[:BODY], arm + [MINE.index('head')])]; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1., max(0., (x - a) / (b - a))))
    floor = Q[:BODY, 1].min(); top, hip, m = J['neck'][1] + .55, J['hips'][1] - .4, 41; an = np.linspace(0, 2 * math.pi, m); D = np.stack([np.sin(an), np.zeros(m), -np.cos(an)], 1); rows = []; hem = floor + .35; last = None
    for y in np.concatenate([np.linspace(top, hip, 12), np.linspace(hip, hem, 13)[1:]]):
        near = torso[abs(torso[:, 1] - y) < .55]; c = np.array([0, y, near[:, 2].mean() * .5]); rad = ((near - c) @ D.T).max(0) * .97 + .3
        if y > J['chest'][1] + 2.6: rad = np.minimum(rad, np.interp(y, [J['chest'][1] + 2.6, top], [2.3, .95]))
        down = max(0., (hip - y) / (hip - hem)); 
        if y <= hip: last = rad if last is None else last; rad = last * (1 - .15 * down) + .3 + 1.55 * down ** .9 + np.sin(an * 9 + 1.2 * down) * .2 * down
        rows.append(c * [1, 1, 1 - down * .6] + D * rad[:, None])
    def wr(p):
        y, side = p[1], ss(-1.6, 1.6, p[0])
        if y > hip: t = ss(J['spine'][1], J['chest'][1] + 1, y); u = ss(hip, J['spine'][1] + .5, y); return bones(chest=t * u, spine=(1 - t) * u, hips=1 - u)
        d = (hip - y) / (hip - hem); L = ss(.0, .8, d) * .74; k = ss(.38, .8, d); return bones(hips=1 - L, thighL=L * side * (1 - k), thighR=L * (1 - side) * (1 - k), shinL=L * side * k, shinR=L * (1 - side) * k)
    add = lambda rows, a, c, w, dens=1., kind=1: (lambda q: parts.append(Part(q[0], q[2], q[3], q[3], q[1], img, kind, dens, None, True)))(sheet(rows, a, c, w)); add(rows, (.002, .0), (.584, .818), wr)
    for s, g in (('L', 1), ('R', -1)):
        A, E_, H = J['arm' + s], J['fore' + s], J['hand' + s]; path = [A + [-g * .25, .45, 0], A + [g * .05, .1, 0], A * .6 + E_ * .4, E_ * .95 + A * .05, E_ * .5 + H * .5, H * .85 + E_ * .15, H + [0, -.35, 0]]; R_ = [.75, .98, .92, .98, 1.15, 1.45, 1.75]; q = []; aa = np.linspace(0, 2 * math.pi, 25)
        for k, (c, r) in enumerate(zip(path, R_)): q.append([c + np.array([math.sin(t) * r * (.92 if k < 4 else .72), -max(0, -math.cos(t)) * (.55 if k > 4 else 0) * (k - 4), math.cos(t) * r - (.22 * (k - 3) if k > 3 else 0)]) for t in aa])
        def ws(p, A=A, E_=E_, H=H, s=s): e = ss(E_[1] + .5, E_[1] - .5, p[1]) if p[1] < E_[1] + .5 else 0; t = 1 - ss(A[1] - .5, A[1] + .5, p[1]); h = 1 - ss(H[1] - .3, H[1] + .9, p[1]); return bones(**{'clav' + s: 1 - t, 'arm' + s: t * (1 - e), 'fore' + s: t * e * (1 - .35 * h), 'hand' + s: t * e * .35 * h})
        add(q, (.608, .36), (.998, .54), ws)
    ny = J['neck'][1] - .35; an2 = np.linspace(0, 2 * math.pi, 37); q = []  # mantle over the shoulders, standing collar at the neck
    for y, rx, rz in [(ny + 1.05, .98, .98), (ny + .75, .8, .82), (ny + .5, .95, .95), (ny + .22, 1.7, 1.25), (ny - .15, 2.35, 1.5), (ny - .8, 2.62, 1.72), (ny - 1.45, 2.7, 1.85)]: q.append([[math.sin(a) * rx, y + (.0 if y > ny else -.25 * abs(math.cos(a)) * (ny - y)), J['neck'][2] - .05 - math.cos(a) * rz + (.12 if y < ny else 0)] for a in an2])
    add(q, (.608, .0), (.998, .35), lambda p: (lambda c: bones(chest=1 - c * .55, clavL=c * .55 * (p[0] > 0), clavR=c * .55 * (p[0] <= 0)))(ss(1., 2.4, abs(p[0]))))
    hd = Q[:BODY][b[:BODY] == MINE.index('head')]; ty = hd[:, 1].max(); by = ty - .78; slab = hd[abs(hd[:, 1] - by) < .22]; hw = np.ptp(slab[:, 0]) / 2 + .1; hl = np.ptp(slab[:, 2]) / 2 + .12; hz = (slab[:, 2].max() + slab[:, 2].min()) / 2; one = lambda p: bones(head=1.); q = []; nose = hd[hd[:, 2].argmax()]; tip = lambda a: .16 * math.cos(a)
    for p in parts:
        if not p.posed and p.kind == 0: p.hide = (Q[p.tri][:, :, 1] > by + .12).all(1) & (MAP[W0[p.tri[:, 0]].argmax(1)] == MINE.index('head'))
    for r, dy in [(hw + 1.75, -.18), (hw + 1.2, .02), (hw + .6, .02), (hw + .1, .0)]: q.append([[math.sin(a) * r, by + dy - tip(a) + .16 * math.sin(a * 2 + .6) * (r - hw) / 1.7, hz - math.cos(a) * (r - hw + hl)] for a in an2])
    add(q, (.002, .87), (.584, .915), one); q = []
    for k in range(10): t = k / 9; r = (hw + .1) * (1 - t) ** 1.02 + .05; q.append([[math.sin(a) * r * (1 + .05 * math.sin(a * 3 + k)) + 1.1 * t ** 3, by - tip(a) * (1 - t) + 4.1 * t - .9 * t ** 4, hz - math.cos(a) * r * (1 + (hl / hw - 1) * (1 - t)) - 1.5 * t ** 2.4] for a in an2])
    add(q, (.002, .853), (.584, .998), one)
    cy = nose[1] - .56; cz = hd[(abs(hd[:, 1] - cy + .25) < .15)][:, 2].max(); q = []  # beard: layered strands hanging from the jaw
    for lay, (dz, ln, wd) in enumerate([(-.02, 3.3, .82), (-.2, 2.8, .8), (.05, 2.1, .56)]):
        q = []
        for k in range(8): t = k / 7; q.append([[math.sin(a) * (wd * (.86 + .5 * math.sin(t * 2.4)) * (1 - .55 * t)), cy + .5 * abs(math.sin(a)) ** 2.5 * (1 - t) - ln * t, cz + dz + .06 - (1 - math.cos(a)) * (1.25 - .7 * t) - .1 * t + .25 * math.sin(t * 3.1)] for a in np.linspace(-1.45, 1.45, 15)])
        for ring in q:
            for p in ring: front = J['neck'][2] + .07 + np.interp(ny - p[1], [-.5, -.22, .15, .8, 1.45, 1.6], [.95, 1.25, 1.5, 1.72, 1.85, 1.5]) * math.sqrt(max(0, 1 - (p[0] / 2.4) ** 2)); p[2] = max(p[2], front + .1 - lay * .02) if p[1] < ny + .45 else p[2]
        add(q, (.61, .57), (.997, .998), lambda p: (lambda c: bones(head=c, chest=1 - c))(ss(ny - 1.6, ny + .3, p[1])), .8, 3)
    for g in (1, -1):
        q = []
        for k in range(6): t = k / 5; c = np.array([g * (.02 + .78 * t), nose[1] - .26 - .52 * t ** 1.7, cz + .16 - .5 * t ** 2]); q.append([c + [0, .1 * (1 - .6 * t) * math.cos(a), .09 * math.sin(a) * (1 - t * .5)] for a in np.linspace(0, 2 * math.pi, 9)])
        add(q, (.62, .6), (.9, .75), one, .6, 3)
    q = []  # long white hair down the back
    for k in range(8): t = k / 7; q.append([[math.sin(a) * (hw + .14) * (1 + .25 * t), by + .1 - 3.3 * t, hz - .1 - math.cos(a) * (hw + .22) * (1 + .1 * t) - .28 * math.sin(t * 3)] for a in np.linspace(-2.2, 2.2, 19)])
    add(q, (.61, .57), (.997, .998), lambda p: (lambda c: bones(head=c, neck=(1 - c) * .4, chest=(1 - c) * .6))(ss(ny - .2, ny + 1.2, p[1])), .8, 3)
    for p in parts:
        if p.posed and p.kind == 3: f = p.tri; p.pos = p.pos.copy()
    return P, [p for p in parts if not (p.kind == 0 and False)]

# ── Police and gang members: ordinary bodies in recolored clothes, with caps, vests, helmets, beanies and bandanas made here.
def kit(style):
    S = 512; r = np.random.default_rng(9); n = cv2.GaussianBlur(r.normal(0, 60, (S, S)).astype(np.float32), (0, 0), .9); im = np.zeros((S, S, 4), np.float32); im[..., 3] = 255; flat = lambda x0, y0, x1, y1, c, k=.12, a=255: im.__setitem__((slice(y0, y1), slice(x0, x1)), np.dstack([np.clip(v + n[y0:y1, x0:x1] * k, 0, 255) for v in c] + [np.full((y1 - y0, x1 - x0), a, np.float32)]))
    if style in ('beanie', 'bandana'):
        flat(0, 0, S, 256, (150, 150, 150), .5, 160); y, x = np.mgrid[0:256, 0:S].astype(np.float32)
        if style == 'beanie': im[:256, :, :3] += (np.sin(x * 1.0) * 24)[..., None]
        else:
            for k in range(70): cx, cy = r.integers(8, S - 8), r.integers(8, 248); cv2.ellipse(im, (int(cx), int(cy)), (7, 3), float(r.integers(0, 180)), 0, 360, (235, 235, 235, 160), 2, cv2.LINE_AA); cv2.circle(im, (int(cx), int(cy)), 2, (60, 60, 60, 160), -1)
    else:
        navy = (58, 34, 22) if style != 'swat' else (34, 32, 30); flat(0, 0, S, 120, navy); flat(0, 120, S, 256, (26, 24, 22), .05); cv2.rectangle(im, (0, 100), (S, 118), (30, 26, 24, 255), -1)
        if style != 'swat': cv2.circle(im, (128, 66), 17, (90, 190, 232, 255), -1, cv2.LINE_AA); cv2.circle(im, (128, 66), 10, (50, 130, 180, 255), 2, cv2.LINE_AA)
    flat(0, 256, S, S, (40, 36, 34), .16)
    for y in range(290, 470, 17): cv2.line(im, (0, y), (S, y), (22, 20, 19, 255), 3)
    im = np.ascontiguousarray(np.clip(im, 0, 255).astype(np.uint8))
    for cx, w in ((128, 84), (384, 92)):
        cv2.rectangle(im, (cx - w, 296), (cx + w, 352), (30, 27, 25, 255), -1); t = 'POLICE'; (tw, th), _ = cv2.getTextSize(t, cv2.FONT_HERSHEY_DUPLEX, 1.35, 3); cv2.putText(im, t, (cx - tw // 2, 338), cv2.FONT_HERSHEY_DUPLEX, 1.35, (236, 238, 238, 255), 3, cv2.LINE_AA)
    for x in (52, 100, 148): cv2.rectangle(im, (x, 380), (x + 38, 436), (48, 44, 42, 255), -1); cv2.rectangle(im, (x, 380), (x + 38, 394), (30, 27, 26, 255), -1)
    return np.clip(im, 0, 255).astype(np.uint8)
def outfitted(c):
    name, style, tint = c[0], c[1], c[2]; P, parts = person(name, *c[3:]); M, X = stand(P); Q = skin(P, W0, M); J = {m: X[h] for m, h in HEADS.items()}; img = kit(style); b = MAP[W0.argmax(1)]; an = np.linspace(0, 2 * math.pi, 33)
    if tint is not None: g = parts[0].img; lum = g[..., :3].astype(np.float32) @ np.array([.2, .5, .3], np.float32); k = np.clip(lum / max(20., np.median(lum)), .35, 1.7)[..., None]; g = g.copy(); g[..., :3] = np.clip(np.array(tint, np.float32) * k, 0, 255); g[..., 3] = 255; parts[0].img = g
    def add(rows, a, z, w, dens=1.): q = sheet(rows, a, z, w); parts.append(Part(q[0], q[2], q[3], q[3], q[1], img, 1, dens, None, True))
    hd = Q[:BODY][b[:BODY] == MINE.index('head')]; ty = hd[:, 1].max(); low = {'cop': .8, 'swat': 1.35, 'beanie': .95, 'bandana': .82}[style]; by = ty - low; near = hd[abs(hd[:, 1] - by) < .22] if style != 'swat' else hd[abs(hd[:, 1] - ty + .8) < .25]; hw, hl = np.ptp(near[:, 0]) / 2 + .1, np.ptp(near[:, 2]) / 2 + .1; hz = (near[:, 2].max() + near[:, 2].min()) / 2; one = lambda p: bones(head=1.); D = lambda rx, y, rz, dz=0., t=0.: [[math.sin(a) * rx, y - t * math.cos(a), hz + dz - math.cos(a) * rz] for a in an]; h = ty - by
    for p in parts:  # hide hair and scalp under whatever is worn
        if not p.posed and p.kind in (0, 3): q = skin(p.pos, p.w, M)[p.tri]; m = MAP[p.w[p.tri[:, 0]].argmax(1)] == MINE.index('head'); up = (q[:, :, 1] > by + .16).all(1) & m; p.hide = up if style != 'swat' else up & ((q[:, :, 2] < hz + hl * .45).all(1) | (q[:, :, 1] > by + .62).any(1))
    dome = lambda out, lift, tilt=0.: [D((hw + out) * math.cos(t * 1.5), by + (h + lift) * math.sin(t * 1.5), (hl + out) * math.cos(t * 1.5), 0, tilt * (1 - t)) for t in np.linspace(0, 1.045, 9)]
    if style == 'cop':
        add([D(hw + .02, by - .04, hl + .02, 0, .05), D(hw + .05, by + .34, hl + .05, 0, .02), D(hw + .42, by + .62, hl + .4, .04, -.12), D(hw + .4, by + .78, hl + .38, .04, -.14), D(hw * .6, by + .98, hl * .6, .0, -.1), D(.02, by + 1.02, .02)], (.998, .0), (.002, .46) , one)
        q = [[[math.sin(a) * (hw + .03 + e * .12), by + .1 - e * .2 * math.cos(a) ** 2 - .05, hz + math.cos(a) * (hl - .02 + e * .62)] for a in np.linspace(-1.15, 1.15, 17)] for e in (0, .5, 1, 1.02, .5, 0)]; q = [[[p[0], p[1] - (.05 if k > 2 else 0), p[2]] for p in ring] for k, ring in enumerate(q)]; add(q[::-1], (.05, .3), (.95, .45), one)
    elif style == 'swat': add([D(hw + .1, by + .1, hl + .1, -.05, -.28)] + dome(.26, .3, -.25), (.998, .22), (.002, .02), one); add([D(hw + .3, by + .55, hl + .3, 0, -.2), D(hw + .33, by + .62, hl + .33, 0, -.2), D(hw + .27, by + .72, hl + .27, 0, -.2)], (.998, .3), (.002, .44), one)
    elif style == 'beanie': add([D(hw + .03, by, hl + .03, 0, .1), D(hw + .13, by + .04, hl + .13, 0, .1), D(hw + .13, by + .34, hl + .13, 0, .08), D(hw + .07, by + .36, hl + .07, 0, .08)] + dome(.07, .22, .05)[3:], (.998, .49), (.002, .0), one)
    else:
        add([D(hw + .02, by, hl + .02, 0, .12)] + dome(.05, .1, .1)[1:], (.998, .49), (.002, .0), one); add([[[g * (.12 + .3 * t) + .1 * math.cos(a), by + .05 - .75 * t, hz - hl - .08 - .22 * t + .05 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 7)] for g in (1,) for t in np.linspace(0, 1, 5)], (.0, .02), (.3, .4), one, .6); add([[[-(.1 + .22 * t) + .09 * math.cos(a), by + .05 - .6 * t, hz - hl - .08 - .16 * t + .05 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 7)] for t in np.linspace(0, 1, 5)], (.4, .02), (.7, .4), one, .6)
    if style in ('cop', 'swat'):  # body armor
        cloth_ = skin(parts[0].pos, parts[0].w, M); cb = MAP[parts[0].w.argmax(1)]; armb = [MINE.index(n + s_) for n in ('arm', 'fore', 'hand', 'fingA', 'fingB', 'clav') for s_ in 'LR']; t_ = cloth_[~np.isin(cb, armb)]; hip, top = J['spine'][1] - .6, J['chest'][1] + 2.1; rows = []; a2 = an + math.pi / 2; DD = np.stack([np.sin(a2), np.zeros(33), -np.cos(a2)], 1)
        for y in np.linspace(hip, top, 9): near = next(q for q in (t_[abs(t_[:, 1] - y) < e] for e in (.4, .8, 1.4, 3, 9)) if len(q) > 24); c0 = np.array([0, y, (near[:, 2].min() + near[:, 2].max()) / 2]); rad = ((near - c0) @ DD.T).max(0); rad = np.minimum(np.convolve(np.r_[rad[-3:-1], rad, rad[1:3]], np.ones(5) / 5, 'valid'), 1.75) + .16; rad = rad * (1 - .3 * np.clip((y - top + 1.1) / 1.1, 0, 1) * np.abs(np.sin(a2)) ** 2); rows.append(c0 + DD * rad[:, None])
        inner = [rows[0] * [.9, 1, .9] + [0, .1, 0]]; rows = inner + rows + [rows[-1] * [.82, 1, 1] + [0, .12, 0]]; ss = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(min(1., max(0., (x - a) / (b_ - a)))); add(rows, (.998, .985), (.002, .515), lambda p: (lambda t: bones(chest=t, spine=1 - t))(ss(J['spine'][1], J['chest'][1] + .8, p[1])))
        for g in (1, -1): f_, k_ = rows[-2][8], rows[-2][24]; q = [[[g * (.92 + dx), y, z] for dx in (-.22, .22, .22, -.22, -.22)] for y, z in [(top - .1, t_[:, 2].min() - .0), (J['chest'][1] + 2.75, J['neck'][2] - .75), (J['chest'][1] + 2.95, J['neck'][2]), (J['chest'][1] + 2.7, J['neck'][2] + .7), (top - .1, rows[-3][8][2])]]; 
    return P, parts
SQUAD = [('c1', 'cop', (58, 34, 23), 'male', 'caucasian', 'young', 'male_worksuit01', 'shoes06', 'short04', 'eyebrow001', 'blue'), ('c2', 'cop', (58, 34, 23), 'female', 'african', 'young', 'female_sportsuit01', 'shoes06', 'bob01', 'eyebrow011', 'brown'), ('s1', 'swat', (38, 35, 33), 'male', 'african', 'middleage', 'male_worksuit01', 'shoes03', 'short03', 'eyebrow007', 'brown', 'max'),
 ('g1', 'bandana', None, 'male', 'african', 'young', 'male_casualsuit06', 'shoes02', None, 'eyebrow006', 'darkbrown', 'max'), ('g2', 'beanie', None, 'male', 'caucasian', 'young', 'male_casualsuit04', 'shoes04', 'short02', 'eyebrow005', 'grey'), ('g3', 'bandana', None, 'female', 'asian', 'young', 'female_casualsuit01', 'shoes01', 'ponytail01', 'eyebrow012', 'brown')]

# ── First-person arm: right hand and forearm with every finger joint, the palm facing left and the fingers pointing forward.
def arms(name='p1'):
    c = next(q for q in CAST if q[0] == name); P, parts = person(*c); M, X = stand(P); W = X['wrist.R']; names = ['fore', 'hand'] + [f'f{f}{k}' for f in range(1, 6) for k in range(1, 4)]; own = np.full(len(PAR), -1)
    for n, k in BN.items():
        if not n.endswith('.R'): continue
        q = n[:-2]
        if q.startswith('lowerarm') or q.startswith('upperarm'): own[k] = 0
        elif q == 'wrist' or q.startswith('metacarpal'): own[k] = 1
        elif q.startswith('finger'): own[k] = names.index('f' + q[6] + q[8])
    turn = lambda p: (lambda g: np.stack([g[..., 0], -g[..., 2], g[..., 1]], -1))(np.stack([-(p[..., 0] - W[0]), p[..., 1] - W[1], -(p[..., 2] - W[2])], -1) * .1)  # hanging down -> pointing along -z, thumb up
    keep = []; full = tex(f'skin_{c[3]}_{c[2]}_{c[1]}.jpg'); fine = next(o for o in [BN['wrist.R']]); lim = own[W0.argmax(1)]; tri = lim[BT]; f = (tri >= 1).all(1) | ((tri >= 0).all(1) & (skin(P, W0, M)[BT].mean(1)[:, 1] < W[1] + 1.0))
    hand = Part(P, W0, BT[f], BU[f], BUV, full, 0, 1.0); sl = parts[0]; wl = own[sl.w.argmax(1)]; g = (wl[sl.tri] == 0).all(1) & (skin(sl.pos, sl.w, M)[sl.tri].mean(1)[:, 1] < X['lowerarm01.R'][1] + 2.4); sleeve = Part(sl.pos, sl.w, sl.tri[g], sl.tuv[g], sl.uv, sl.img, 1, .55, sl.nrm); parts = [hand, sleeve]; islands(hand); im, nm, s = atlas(parts, 1024, 4); V, I = merge(parts, M, 0)
    pos = np.concatenate([np.zeros((0, 3))]); full_w = []; out = []
    for p in parts:
        q = skin(p.pos, p.w, M); n = normals(q, p.tri); key = np.round(np.concatenate([p.tri.reshape(-1, 1), p.auv.reshape(-1, 2) * 16384], 1)).astype(np.int64); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = u[:, 0]; w = np.zeros((len(v), 17), np.float32)
        for k in range(len(PAR)):
            if own[k] >= 0: w[:, own[k]] += p.w[v, k]
        w /= np.maximum(w.sum(1, keepdims=True), 1e-6); R3 = turn(q[v]); nn = turn(n[v] * 10 + W); out.append((R3, nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9), p.auv.reshape(-1, 2)[first], w, np.full(len(v), p.kind), inv.reshape(-1, 3)))
    base = 0; I = []; 
    for o in out: I.append(o[5] + base); base += len(o[0])
    V = [np.concatenate([o[k] for o in out]) for k in range(5)]; I = np.concatenate(I); w = V[3]; k4 = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, k4, 1); ww /= ww.sum(1, keepdims=True); J = [turn(X[n + '.R']) for n in ['lowerarm01', 'wrist'] + [f'finger{f}-{k}' for f in range(1, 6) for k in range(1, 4)]]; tips = []
    for f in range(1, 6): d = J[2 + (f - 1) * 3 + 2] - J[2 + (f - 1) * 3 + 1]; tips.append((J[2 + (f - 1) * 3 + 2] + d * .8).tolist())
    d = OUT + '_arm'; os.makedirs(d, exist_ok=True); np.concatenate([V[0], V[1], V[2], V[4][:, None], k4, ww], 1).astype(np.float32).tofile(d + '/v.bin'); I.astype(np.uint32).tofile(d + '/i.bin'); json.dump({'joints': [j.tolist() for j in J], 'names': names, 'tips': tips, 'v': len(V[0]), 'i': int(I.size)}, open(d + '/a.json', 'w'))
    # Skin detail finer than the photo: pores, creases over the knuckles and faint veins, as height -> normals and a touch of color.
    S = 1024; r = np.random.default_rng(3); skinpx = np.zeros((S, S), np.uint8)
    for t in np.round(parts[0].auv * S).astype(np.int32): cv2.fillConvexPoly(skinpx, t, 255)
    L = cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2LAB)[..., 0].astype(np.float32); crease = (L - cv2.GaussianBlur(L, (0, 0), 5)); pts = r.random((9000, 2)) * S; lab = np.full((S, S), 255, np.uint8); lab[pts[:, 1].astype(int), pts[:, 0].astype(int)] = 0; cell = cv2.distanceTransform(lab, cv2.DIST_L2, 3); cell = np.minimum(cell / 5.5, 1.3); H = crease * .35 - cell ** 2 * .9 + cv2.GaussianBlur(r.normal(0, 1, (S, S)).astype(np.float32), (0, 0), .8) * .6; H = np.where(skinpx > 0, H, 0); hx, hy = cv2.Sobel(H, cv2.CV_32F, 1, 0, scale=.125), cv2.Sobel(H, cv2.CV_32F, 0, 1, scale=.125); N = np.dstack([np.full((S, S), 1., np.float32), hy * .16, -hx * .16]); N /= np.linalg.norm(N, axis=2, keepdims=True); N = N * 127 + 128; nm = np.where(skinpx[..., None] > 0, N, nm).astype(np.uint8)
    im = im.astype(np.float32); im[..., :3] = np.where(skinpx[..., None] > 0, im[..., :3] * (1 - .05 * cell[..., None] ** 2) + crease[..., None] * .5, im[..., :3]); cv2.imwrite(d + '/c.png', np.clip(im, 0, 255).astype(np.uint8)); cv2.imwrite(d + '/n.png', nm); print('arm', len(V[0]), 'verts', len(I), 'tris', 'texels/unit', round(s))
CAST.append(('p1', 'male', 'caucasian', 'young', 'male_casualsuit02', 'shoes01', 'short04', 'eyebrow001', 'brown'))
if __name__ == '__main__':
    only = sys.argv[3:]
    for c in CAST:
        if not only or c[0] in only: finish(c[0], *person(*c), LODS)
    for c in SQUAD:
        if not only or c[0] in only: finish(c[0], *outfitted(c), LODS)
    if not only or 'w1' in only: finish('w1', *wizard(), [8200, 3000, 900])
    if not only or 'arm' in only: arms()
