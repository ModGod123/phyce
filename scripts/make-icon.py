"""Draws the app icon: a trial lens above the red and green vision-test bar."""
import math, os
from PIL import Image, ImageDraw
N, out = 1024, os.path.join(os.path.dirname(__file__), '..')
im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.rounded_rectangle((24, 24, N - 24, N - 24), 150, fill=(243, 245, 239, 255))
stops = [(255, 0, 110), (255, 190, 11), (6, 214, 160), (17, 138, 178), (247, 37, 133)]
def col(t):
    x = (t % 1) * 5; i = int(x); f = x - i; f = f * f * (3 - 2 * f); a, b = stops[i % 5], stops[(i + 1) % 5]; return [a[k] + (b[k] - a[k]) * f for k in range(3)]
R, cx, cy, S = 330, 512, 440, 2 * 330; lens = Image.new('RGB', (S, S)); px = lens.load()
for j in range(S):
    for i in range(S):
        u, v = i / R - 1, j / R - 1; r = math.hypot(u, v); a = math.atan2(v, u); q = r * 2.4 + .2 * math.cos(a * 6 + r * 4); c = col(q * .5); s = .45 + .65 * (.5 + .5 * math.cos(q * 12.6)); px[i, j] = tuple(min(255, int(k * s)) for k in c)
mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).ellipse((0, 0, S - 1, S - 1), fill=255)
d.rectangle((cx - 34, cy - R - 84, cx + 34, cy - R), fill=(20, 24, 26)); d.ellipse((cx - R - 44, cy - R - 44, cx + R + 44, cy + R + 44), fill=(20, 24, 26)); d.ellipse((cx - R - 30, cy - R - 30, cx + R + 30, cy + R + 30), fill=(170, 177, 172)); im.paste(lens, (cx - R, cy - R), mask)
d.rectangle((170, 868, 512, 916), fill=(10, 127, 80)); d.rectangle((512, 868, 854, 916), fill=(207, 31, 46))
im.resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'public/icon.png')); im.save(os.path.join(out, 'build/icon.ico'), sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
