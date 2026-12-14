"""Sound strips of the theory tabs «Гласные» and «Безударные слоги»: what each 10 ms of a clip is.

Usage: python3 -I scripts/strips.py audio w_pen.wav w_penn.wav ...  → audio/strips.json

Per 10 ms frame (centre = k * 10 ms, 30 ms Hann window):
- loudness: dB below the clip's loudest frame, kept as 0..9 (9 = loudest, 0 = 45 dB down or quieter);
- class: ' ' quiet (more than 35 dB down), '-' voiceless noise (s, t, k, h, a burst), 'V' vowel,
  'n' nasal hum (voiced, little energy in the vowel band).
Voicing is Praat's (the whisper sidecar's POST /v1/pitch, the same F0 the toneme lines use). A voiced frame
is a vowel when its 700–3000 Hz band (vowel formants) is no more than 16 dB below its 60–500 Hz band;
a nasal murmur — n, m and a syllabic n — has almost nothing up there (plan 91, R3: Finn's [n̩] 0.00–0.01).
Coarse on purpose: the strip shows where a vowel is and how long, not which vowel. A lone frame between two
frames of one class takes their class.
"""
import json, sys, urllib.request, wave

import numpy as np

PITCH = 'http://localhost:8001/v1/pitch'
ROOT = sys.argv[1]
FILES = sys.argv[2:]


def strip(path):
    raw = open(path, 'rb').read()
    with wave.open(path) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(float)
        sr = w.getframerate()
    dur = int(len(x) / sr * 1000)
    req = urllib.request.Request(f'{PITCH}?segments=0-{dur}', data=raw, method='POST',
                                 headers={'content-type': 'audio/wav'})
    res = json.loads(urllib.request.urlopen(req, timeout=60).read())
    step, pts = res['stepMs'], res['segments'][0]['points']
    n = int(sr * 0.03)
    fr = np.fft.rfftfreq(n, 1 / sr)
    frames = []
    for k in range(len(pts)):
        a = max(0, int(k * step * sr / 1000) - n // 2)
        seg = x[a:a + n]
        if len(seg) < n:
            seg = np.pad(seg, (0, n - len(seg)))
        s = np.abs(np.fft.rfft(seg * np.hanning(n))) ** 2
        total = 10 * np.log10(s.sum() + 1e-9)
        low = 10 * np.log10(s[(fr > 60) & (fr < 500)].sum() + 1e-9)
        mid = 10 * np.log10(s[(fr > 700) & (fr < 3000)].sum() + 1e-9)
        frames.append((total, pts[k] is not None, mid - low))
    peak = max(f[0] for f in frames)
    cls, lvl = '', ''
    for total, voiced, tilt in frames:
        down = peak - total
        lvl += str(max(0, min(9, int((45 - down) / 5))))
        cls += ' ' if down > 35 else ('-' if not voiced else ('V' if tilt > -16 else 'n'))
    # A lone frame between two frames of one class takes theirs: a 10 ms flip is the measure, not the sound.
    fixed = list(cls)
    for i in range(1, len(cls) - 1):
        if cls[i - 1] == cls[i + 1]:
            fixed[i] = cls[i - 1]
    cls = ''.join(fixed)
    return {'step': step, 'durMs': dur, 'c': cls, 'l': lvl}


out = {}
for f in FILES:
    out[f] = strip(f'{ROOT}/{f}')
    print(f.ljust(16), '|' + out[f]['c'] + '|', flush=True)
json.dump(out, open(f'{ROOT}/strips.json', 'w'), ensure_ascii=False, indent=1)
