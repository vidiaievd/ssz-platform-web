"""Synthesize theory example clips through ai-service's internal reference-clip routes (dev stand).

Word alone: POST /api/v1/internal/reference-clips/word (voice by voice until one passes);
toneme words with checkTone. Carrier frame: POST /api/v1/internal/reference-clips.
Writes trimmed WAVs and a manifest with voice, accuracy and the toneme measure.
"""
import base64, io, json, sys, time, urllib.request, wave, array

OUT = sys.argv[1]
TOKEN = sys.argv[2]
BASE = 'http://localhost:3010/api/v1/internal/reference-clips'
VOICES = ['nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO-IselinNeural']

TONE_WORDS = ['bønder', 'bønner', 'hjemmet', 'hjemme', 'hesten', 'hester', 'dagen', 'dager', 'gutten', 'gutter',
              'kaffe', 'onkel', 'sykkel', 'vinter', 'kino', 'middag', 'mannen', 'fisken',
              'jente', 'tante', 'gate', 'kake', 'uke', 'skole', 'skolen', 'lampe', 'søster', 'morgen', 'fiske',
              'biler', 'føtter', 'synger', 'sitter', 'sover', 'sove', 'snakker', 'kaster', 'spise']
PLAIN_WORDS = ['hus', 'bil', 'banan', 'hotell',
               'nei', 'hei', 'vei', 'stein', 'geit', 'jeg', 'meg', 'deg', 'seg', 'regn', 'tegn',
               'øy', 'høy', 'støy', 'nøye', 'døgn', 'sau', 'tau', 'august', 'europa', 'hai', 'mai', 'kai', 'konvoi']
FRAME_WORDS = ['bønder', 'bønner', 'hjemmet', 'hjemme']


def slug(word):
    return word.replace('ø', 'o_').replace('æ', 'ae').replace('å', 'aa')


def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST',
                                 headers={'x-internal-token': TOKEN, 'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def trim(wav_bytes):
    """Cut to the voice: -50 dB of the peak, 100 ms before, 150 ms after (as media's trimSilence)."""
    with wave.open(io.BytesIO(wav_bytes)) as w:
        rate, width, ch = w.getframerate(), w.getsampwidth(), w.getnchannels()
        pcm = array.array('h', w.readframes(w.getnframes()))
    peak = max((abs(s) for s in pcm), default=0)
    if peak == 0:
        return wav_bytes
    floor = peak * (10 ** (-50 / 20))
    idx = [i for i, s in enumerate(pcm) if abs(s) >= floor]
    a = max(0, idx[0] - int(0.10 * rate))
    b = min(len(pcm), idx[-1] + int(0.15 * rate))
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(ch); w.setsampwidth(width); w.setframerate(rate)
        w.writeframes(pcm[a:b].tobytes())
    return out.getvalue()


manifest = {}
for word, check in [(w, True) for w in TONE_WORDS] + [(w, False) for w in PLAIN_WORDS]:
    entry = {'tries': []}
    for voice in VOICES:
        res = post(BASE + '/word', {'language': 'nb', 'word': word, 'voice': voice, 'checkTone': check})
        time.sleep(1.2)
        status = res.get('status')
        entry['tries'].append({'voice': voice, 'status': status, 'reason': res.get('reason') or res.get('errorCode')})
        if status == 'ok':
            clip = res['clip']
            data = trim(base64.b64decode(clip['wav']))
            name = f'w_{slug(word)}.wav'
            open(f'{OUT}/{name}', 'wb').write(data)
            entry.update({'file': name, 'voice': voice, 'accuracy': clip.get('accuracy'), 'tone': clip.get('tone'),
                          'measure': clip.get('measure')})
            break
        if status in ('refused', 'failed'):
            break
    manifest[word] = entry
    print(word, entry.get('voice'), entry.get('measure'), [t['status'] for t in entry['tries']], flush=True)

frames = {}
for word in FRAME_WORDS:
    res = post(BASE, {'language': 'nb', 'word': word})
    time.sleep(1.2)
    status = res.get('status')
    rec = {'status': status, 'reason': res.get('reason')}
    if status == 'ok':
        clip = res['clip']
        name = f'f_{slug(word)}.wav'
        open(f'{OUT}/{name}', 'wb').write(trim(base64.b64decode(clip['wav'])))
        rec.update({'file': name, 'voice': clip.get('voice'), 'sentence': clip.get('sentence'), 'tone': res.get('tone')})
    frames[word] = rec
    print('frame', word, rec, flush=True)

json.dump({'words': manifest, 'frames': frames}, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
