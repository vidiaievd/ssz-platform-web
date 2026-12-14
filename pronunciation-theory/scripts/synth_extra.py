"""Add plain word clips (no toneme check) to the theory manifest: word alone, voice by voice until one passes.

Also keeps the clip's sounds with their times on the trimmed WAV (`timed`) — the length tiles of the vowels tab.
A fourth argument `tone` asks for the toneme check too (checkTone): a word of toneme 2 said alone often comes out
as toneme 1, and an example must not teach the wrong melody. A word no voice says right is left without a file.
"""
import base64, io, json, sys, time, urllib.request, wave

import numpy as np

OUT, TOKEN, WORDS = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
TONE = len(sys.argv) > 4 and sys.argv[4] == 'tone'
BASE = 'http://localhost:3010/api/v1/internal/reference-clips/word'
VOICES = ['nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO-IselinNeural']


def slug(w):
    return w.replace('ø', 'o_').replace('æ', 'ae').replace('å', 'aa')


def trim(wav_bytes):
    with wave.open(io.BytesIO(wav_bytes)) as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2')
    peak = int(np.max(np.abs(pcm.astype(np.int32))))
    idx = np.nonzero(np.abs(pcm.astype(np.int32)) >= peak * 10 ** (-50 / 20))[0]
    a, b = max(0, int(idx[0]) - 1600), min(pcm.size, int(idx[-1]) + 2400)
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(pcm[a:b].tobytes())
    return out.getvalue(), a / 16


m = json.load(open(f'{OUT}/manifest.json'))
for word in WORDS:
    entry = {'tries': []}
    for voice in VOICES:
        req = urllib.request.Request(BASE, method='POST', data=json.dumps(
            {'language': 'nb', 'word': word, 'voice': voice, 'checkTone': TONE}).encode(),
            headers={'x-internal-token': TOKEN, 'content-type': 'application/json'})
        res = json.loads(urllib.request.urlopen(req, timeout=60).read())
        time.sleep(1.2)
        entry['tries'].append({'voice': voice, 'status': res.get('status'), 'reason': res.get('reason')})
        if res.get('status') == 'ok':
            clip = res['clip']
            name = f'w_{slug(word)}.wav'
            data, cut = trim(base64.b64decode(clip['wav']))
            open(f'{OUT}/{name}', 'wb').write(data)
            # The sounds' times are on the WAV before the trim: shift them by the cut front.
            timed = [{'symbol': s['symbol'], 'startMs': round(s['startMs'] - cut), 'durationMs': s['durationMs']}
                     for s in clip.get('sounds') or [] if s.get('startMs') is not None]
            entry.update({'file': name, 'voice': voice, 'accuracy': clip.get('accuracy'), 'tone': clip.get('tone'),
                          'measure': clip.get('measure'), 'toneChecked': TONE, 'sounds': ' '.join(s['symbol'] for s in clip.get('sounds') or []) or None,
                          'timed': timed or None})
            break
        if res.get('status') in ('refused', 'failed'):
            break
    m['words'][word] = entry
    print(word, entry.get('voice'), entry.get('accuracy'), entry.get('sounds'),
          [f"{t['status']}:{t['reason']}" if t['reason'] else t['status'] for t in entry['tries']], flush=True)
json.dump(m, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
