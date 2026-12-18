"""A toneme-2 word for an example, cut out of the carrier sentence (plan 91, Ф1).

Usage: python3 -I scripts/carrier_cut.py audio "$TOKEN" "jente,gate"

Said alone, most toneme-2 words come out of the synthesis as toneme 1 (the toneme check rejects them with every
voice). In the carrier "Nå sier jeg … igjen." the same voices pass: POST /api/v1/internal/reference-clips
synthesizes it voice by voice and keeps the first clip whose toneme agrees with the lexicon, with the word's
span in the clip. The word is cut on that span (20 ms more on each side, 15 ms fades), heard back by the whisper
sidecar (POST /v1/transcribe) and written as w_<word>.wav with a manifest entry (`fromCarrier`, `heard`).
A cut whose transcript is not the word is kept off the manifest — the caller picks another example.
"""
import base64, io, json, sys, time, urllib.request, wave

import numpy as np

OUT, TOKEN, WORDS = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
BASE = 'http://localhost:3010/api/v1/internal/reference-clips'
HEAR = 'http://localhost:8001/v1/transcribe?language=no'
RATE = 16000


def slug(w):
    return w.replace('ø', 'o_').replace('æ', 'ae').replace('å', 'aa')


def cut(wav_bytes, a_ms, b_ms):
    with wave.open(io.BytesIO(wav_bytes)) as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(float)
    a, b = max(0, int((a_ms - 20) * RATE / 1000)), min(pcm.size, int((b_ms + 20) * RATE / 1000))
    seg = pcm[a:b].copy()
    fade = int(0.015 * RATE)
    seg[:fade] *= np.linspace(0, 1, fade)
    seg[-fade:] *= np.linspace(1, 0, fade)
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(np.round(seg).astype('<i2').tobytes())
    return out.getvalue()


def heard(wav_bytes):
    req = urllib.request.Request(HEAR, data=wav_bytes, method='POST', headers={'content-type': 'audio/wav'})
    res = json.loads(urllib.request.urlopen(req, timeout=120).read())
    return (res.get('text') or '').strip(' .,!?').lower()


m = json.load(open(f'{OUT}/manifest.json'))
for word in WORDS:
    req = urllib.request.Request(BASE, method='POST', data=json.dumps({'language': 'nb', 'word': word}).encode(),
                                 headers={'x-internal-token': TOKEN, 'content-type': 'application/json'})
    res = json.loads(urllib.request.urlopen(req, timeout=120).read())
    time.sleep(1.2)
    tries = [f"{t.get('voice')}:{t.get('outcome')}" for t in res.get('tries') or []]
    if res.get('status') != 'ok':
        print(word, res.get('status'), res.get('reason') or res.get('errorCode'), tries, flush=True)
        continue
    clip = res['clip']
    data = cut(base64.b64decode(clip['wav']), clip['word']['startMs'], clip['word']['endMs'])
    got = heard(data)
    ok = got.replace(' ', '') == word.lower()
    print(word, clip['voice'], f"{clip['word']['startMs']}-{clip['word']['endMs']}", 'heard:', repr(got), 'ok' if ok else 'NOT THE WORD', tries, flush=True)
    if not ok:
        continue
    name = f'w_{slug(word)}.wav'
    open(f'{OUT}/{name}', 'wb').write(data)
    m['words'][word] = {'file': name, 'voice': clip['voice'], 'tone': res.get('tone'), 'toneChecked': True,
                        'fromCarrier': clip['sentence'], 'heard': got, 'tries': tries}
json.dump(m, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
