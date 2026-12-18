"""Second pass over the theory clips: toneme words again with their sound timings, their F0 curves,
and a "melody only" hum of each.

Word alone: ai-service POST /api/v1/internal/reference-clips/word with checkTone (the voice that
passed before is tried first). F0: the whisper sidecar's POST /v1/pitch (Praat, semitones from the
clip's median, every 10 ms) — the same tracker the toneme measure reads. The hum is a dark harmonic
tone that follows the clip's F0 where it is voiced, loud where the clip is loud: the melody without
the sounds.

Writes w_<slug>.wav (when re-synthesized), m_<slug>.wav and analysis.json next to manifest.json.
"""
import base64, io, json, sys, time, urllib.request, wave

import numpy as np

OUT = sys.argv[1]
TOKEN = sys.argv[2]
BASE = 'http://localhost:3010/api/v1/internal/reference-clips'
PITCH = 'http://localhost:8001/v1/pitch'
VOICES = ['nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO-IselinNeural']
RATE = 16000

NEW_WORDS = ['stolen', 'stoler', 'fisker', 'datter', 'lærer', 'mamma', 'pappa', 'jenta', 'eple']


def slug(word):
    return word.replace('ø', 'o_').replace('æ', 'ae').replace('å', 'aa')


def post_json(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST',
                                 headers={'x-internal-token': TOKEN, 'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def read_pcm(wav_bytes):
    with wave.open(io.BytesIO(wav_bytes)) as w:
        assert (w.getnchannels(), w.getsampwidth(), w.getframerate()) == (1, 2, RATE)
        return np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float64)


def wav_of(pcm):
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(np.clip(np.round(pcm), -32768, 32767).astype('<i2').tobytes())
    return out.getvalue()


def trim(pcm):
    """Cut to the voice (-50 dB of the peak, 100 ms before, 150 ms after); returns (pcm, offset in samples)."""
    peak = np.max(np.abs(pcm)) if pcm.size else 0
    if peak == 0:
        return pcm, 0
    idx = np.nonzero(np.abs(pcm) >= peak * 10 ** (-50 / 20))[0]
    a = max(0, int(idx[0]) - int(0.10 * RATE))
    b = min(pcm.size, int(idx[-1]) + int(0.15 * RATE))
    return pcm[a:b], a


def pitch_of(wav_bytes, dur_ms):
    end = min(dur_ms, 2000)
    req = urllib.request.Request(f'{PITCH}?segments=0-{end}', data=wav_bytes, method='POST',
                                 headers={'content-type': 'audio/wav'})
    with urllib.request.urlopen(req, timeout=60) as r:
        res = json.loads(r.read())
    return {'refHz': res['referenceHz'], 'stepMs': res['stepMs'], 'points': res['segments'][0]['points']}


def hum(pcm, pitch):
    """A hum on the clip's melody: F0 from the curve, loudness from the clip, silence where it is unvoiced."""
    step = pitch['stepMs']
    ref = pitch['refHz']
    pts = pitch['points']
    n = len(pts)
    voiced = np.array([p is not None for p in pts])
    st = np.array([p if p is not None else np.nan for p in pts], dtype=float)
    # Voiced islands shorter than 40 ms are tracker noise, not a syllable.
    i = 0
    while i < n:
        if voiced[i]:
            j = i
            while j < n and voiced[j]:
                j += 1
            if (j - i) * step < 40:
                voiced[i:j] = False
                st[i:j] = np.nan
            i = j
        else:
            i += 1
    if not voiced.any():
        return None
    idx = np.arange(n)
    st_filled = np.interp(idx, idx[voiced], st[voiced])
    # Loudness of each 10 ms frame (30 ms window) of the clip, compressed so quiet syllables still sound.
    rms = np.zeros(n)
    half = int(0.015 * RATE)
    for k in range(n):
        c = int(k * step / 1000 * RATE)
        seg = pcm[max(0, c - half):c + half]
        rms[k] = np.sqrt(np.mean(seg ** 2)) if seg.size else 0.0
    amp = np.where(voiced, (rms / (rms.max() or 1)) ** 0.6, 0.0)
    # Smooth the switches on and off (no clicks): 30 ms moving average.
    amp = np.convolve(amp, np.ones(3) / 3, mode='same')
    total = int(n * step / 1000 * RATE)
    t_frames = idx * step / 1000
    t = np.arange(total) / RATE
    f0 = ref * 2 ** (np.interp(t, t_frames, st_filled) / 12)
    a = np.interp(t, t_frames, amp)
    phase = 2 * np.pi * np.cumsum(f0) / RATE
    sig = sum((0.55 ** (k - 1)) * np.sin(k * phase) for k in range(1, 7))
    sig = sig * a
    peak = np.max(np.abs(sig)) or 1
    return sig / peak * 0.7 * 32767


def main():
    manifest = json.load(open(f'{OUT}/manifest.json'))
    prev = manifest['words']
    tone_words = [w for w, e in prev.items() if e.get('tone') in (1, 2) and e.get('measure')] + NEW_WORDS
    analysis = {'words': {}, 'frames': {}}

    for word in tone_words:
        before = prev.get(word, {})
        order = ([before['voice']] if before.get('voice') else []) + [v for v in VOICES if v != before.get('voice')]
        entry = None
        tries = []
        for voice in order:
            res = post_json(BASE + '/word', {'language': 'nb', 'word': word, 'voice': voice, 'checkTone': True})
            time.sleep(1.2)
            tries.append({'voice': voice, 'status': res.get('status'), 'reason': res.get('reason') or res.get('errorCode')})
            if res.get('status') == 'ok':
                clip = res['clip']
                pcm, offset = trim(read_pcm(base64.b64decode(clip['wav'])))
                shift = offset * 1000 / RATE
                name = f'w_{slug(word)}.wav'
                open(f'{OUT}/{name}', 'wb').write(wav_of(pcm))
                sounds = [{'symbol': s['symbol'], 'startMs': round(s['startMs'] - shift), 'durationMs': s['durationMs']}
                          for s in (clip.get('sounds') or [])]
                entry = {'file': name, 'voice': voice, 'tone': clip.get('tone'), 'measure': clip.get('measure'),
                         'accuracy': clip.get('accuracy'), 'sounds': sounds or None}
                break
            if res.get('status') in ('refused', 'failed'):
                break
        if entry is None and before.get('file'):
            # Kept from the first pass: same audio, no timings.
            entry = {'file': before['file'], 'voice': before['voice'], 'tone': before['tone'],
                     'measure': before['measure'], 'accuracy': before.get('accuracy'), 'sounds': None}
        if entry is None:
            analysis['words'][word] = {'tries': tries}
            print(word, 'no clip', [t['status'] + ':' + str(t['reason']) for t in tries], flush=True)
            continue
        entry['tries'] = tries
        analysis['words'][word] = entry
        print(word, entry['voice'], entry['measure'], 'sounds' if entry['sounds'] else 'no sounds', flush=True)

    for word, f in manifest['frames'].items():
        if f.get('file'):
            analysis['frames'][word] = {'file': f['file'], 'voice': f['voice'], 'tone': f['tone'], 'sentence': f['sentence']}

    for group in ('words', 'frames'):
        for word, e in analysis[group].items():
            if not e.get('file'):
                continue
            data = open(f'{OUT}/{e["file"]}', 'rb').read()
            pcm = read_pcm(data)
            dur = round(pcm.size * 1000 / RATE)
            e['durMs'] = dur
            p = pitch_of(data, dur)
            e['pitch'] = p
            sig = hum(pcm[: int(min(dur, 2000) * RATE / 1000)], p)
            if sig is not None:
                name = ('m_' if group == 'words' else 'mf_') + slug(word) + '.wav'
                open(f'{OUT}/{name}', 'wb').write(wav_of(sig))
                e['hum'] = name
            print('pitch', group, word, p['refHz'], sum(1 for x in p['points'] if x is not None), '/', len(p['points']), flush=True)

    json.dump(analysis, open(f'{OUT}/analysis.json', 'w'), ensure_ascii=False, indent=1)


main()
