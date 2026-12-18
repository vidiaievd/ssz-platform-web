"""Norwegian clips the word path cannot make (phrases, letter names): Azure TTS directly, heard back by NB-Whisper.

Usage: python3 -I scripts/tts_nb.py audio '[["p_har_du.wav", "har du", "har du"], ["l_b.wav", "<say-as interpret-as=\"characters\">B</say-as>", "b"]]'
Each item: file, SSML inside <voice> (plain text or markup), what the recogniser should hear (lower case, any
punctuation ignored; several answers split by |). The clip is kept only if what Whisper hears starts with one of
them (it adds words of its own after a short clip); the
result goes to manifest.json under "extra" (file, voice, heard) so the build and the next session see it.
Voices: Finn, then Pernille, then Iselin — as synth_extra.py. No toneme check: use this only where the
toneme does not matter (a phrase for its consonant, a letter name) — a toneme example goes through synth_extra.py.
"""
import os, io, json, re, subprocess, sys, time, urllib.request, wave

import numpy as np

OUT = sys.argv[1]
ITEMS = json.loads(sys.argv[2])
VOICES = ['nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO-IselinNeural']
WHISPER = 'http://localhost:8001/v1/transcribe?model=nb-whisper-small-verbatim&language=no'
env = open(os.environ.get('SSZ_ENV_FILE') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../ssz-platform/infrastructure/.env.dev'), encoding='utf-8').read()
KEY = re.search(r'^AZURE_SPEECH_KEY=(.*)$', env, re.M).group(1).strip().strip('"')
BASE = subprocess.run(['docker', 'exec', 'infrastructure-postgres-1', 'sh', '-c',
                       'psql -U "$POSTGRES_USER" -d ai_db -At -c "select base_url from ai_providers where code=\'azure-tts\'"'],
                      capture_output=True, text=True, check=True).stdout.strip()


def trim(wav_bytes):
    with wave.open(io.BytesIO(wav_bytes)) as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2')
    peak = int(np.max(np.abs(pcm.astype(np.int32))))
    idx = np.nonzero(np.abs(pcm.astype(np.int32)) >= peak * 10 ** (-50 / 20))[0]
    a, b = max(0, int(idx[0]) - 1600), min(pcm.size, int(idx[-1]) + 2400)
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(pcm[a:b].tobytes())
    return out.getvalue()


def norm(s):
    return re.sub(r'[^\wæøå ]', '', s.lower()).strip()


m = json.load(open(f'{OUT}/manifest.json'))
extra = m.setdefault('extra', {})
for name, inner, expect in ITEMS:
    want = {norm(x) for x in expect.split('|')}
    entry = {'tries': []}
    for voice in VOICES:
        ssml = f'<speak version="1.0" xml:lang="nb-NO"><voice name="{voice}">{inner}</voice></speak>'
        req = urllib.request.Request(BASE.rstrip('/') + '/cognitiveservices/v1', method='POST', data=ssml.encode(), headers={
            'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'riff-16khz-16bit-mono-pcm', 'User-Agent': 'ssz-theory-draft'})
        data = trim(urllib.request.urlopen(req, timeout=60).read())
        time.sleep(0.6)
        heard = json.loads(urllib.request.urlopen(urllib.request.Request(
            WHISPER, method='POST', data=data, headers={'content-type': 'audio/wav'}), timeout=60).read())
        text = norm(' '.join(w['text'] for w in heard.get('words', [])))
        entry['tries'].append({'voice': voice, 'heard': text})
        # Whisper invents words after a short clip ends (har du → «har du vær så god»): the synthesiser says
        # nothing extra, so the expected words at the start of what was heard are enough.
        if any(text == x or text.startswith(x + ' ') for x in want):
            open(f'{OUT}/{name}', 'wb').write(data)
            entry.update({'file': name, 'voice': voice, 'heard': text})
            break
    extra[name] = entry
    print(name, entry.get('voice'), [t['heard'] for t in entry['tries']], flush=True)
json.dump(m, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
