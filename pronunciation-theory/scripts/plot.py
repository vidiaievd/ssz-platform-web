"""Quick look at the F0 curves: a PNG grid, one panel per word, vowels shaded (no plotting library here)."""
import json, math, sys, zlib, struct
import numpy as np

A = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
words = sys.argv[3].split(',')
VOWELS = set('aeiouyøæåɑɛɪʊʉœʏɔəɐɒʌ')
W, H, COLS = 360, 150, 4
rows = math.ceil(len(words) / COLS)
img = np.full((rows * H, COLS * W, 3), 255, np.uint8)
FONT = None

def line(a, x0, y0, x1, y1, col, th=2):
    n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
    for t in np.linspace(0, 1, n):
        x, y = int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t))
        a[max(0, y - th // 2):y + th // 2 + 1, max(0, x - th // 2):x + th // 2 + 1] = col

for i, w in enumerate(words):
    e = A['words'].get(w) or A['frames'].get(w.split(':')[-1])
    if w.startswith('f:'):
        e = A['frames'][w[2:]]
    ox, oy = (i % COLS) * W, (i // COLS) * H
    panel = img[oy:oy + H, ox:ox + W]
    panel[:, -1] = 0; panel[-1, :] = 0
    if not e or not e.get('pitch'):
        continue
    p = e['pitch']; dur = e['durMs']
    sx = lambda ms: 10 + (W - 20) * ms / dur
    # absolute semitones re 100 Hz (female voices re 200 Hz) on a fixed 16-semitone window
    base = 200 if p['refHz'] > 150 else 100
    vals = [v + 12 * math.log2(p['refHz'] / base) for v in p['points'] if v is not None]
    lo = (min(vals) + max(vals)) / 2 - 9
    def sy(st):
        abs_st = st + 12 * math.log2(p['refHz'] / base)
        return H - 15 - (abs_st - lo) / 18 * (H - 30)
    for s in e.get('sounds') or []:
        if any(c in VOWELS for c in s['symbol']):
            x0, x1 = int(sx(s['startMs'])), int(sx(s['startMs'] + s['durationMs']))
            panel[5:H - 5, max(0, x0):min(W, x1)] = (225, 232, 255)
    for k in range(5):
        y = int(H - 15 - k * (H - 30) / 4); panel[y, 10:W - 10] = (210, 210, 210)
    prev = None
    for k, v in enumerate(p['points']):
        if v is None:
            prev = None; continue
        pt = (sx(k * p['stepMs']), sy(v))
        if prev:
            line(panel, prev[0], prev[1], pt[0], pt[1], (200, 16, 46) if (e.get('tone') == 2) else (31, 79, 209), 3)
        prev = pt

def png(a, path):
    h, w, _ = a.shape
    raw = b''.join(b'\x00' + a[y].tobytes() for y in range(h))
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
png(img, OUT)
print('\n'.join(f'{i}: {w}' for i, w in enumerate(words)))
