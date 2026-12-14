"""Synthesize words as a Russian or Ukrainian speaker would read them (Azure TTS, ru-RU / uk-UA voice)."""
import os, io, json, re, subprocess, sys, time, urllib.request, wave
import numpy as np

OUT = sys.argv[1]
ITEMS = json.loads(sys.argv[2])  # [[file, voice, text], ...]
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
    return out.getvalue(), (b - a) / 16


for name, voice, text in ITEMS:
    lang = voice[:5]
    ssml = f'<speak version="1.0" xml:lang="{lang}"><voice name="{voice}">{text}</voice></speak>'
    req = urllib.request.Request(BASE.rstrip('/') + '/cognitiveservices/v1', method='POST', data=ssml.encode(), headers={
        'Ocp-Apim-Subscription-Key': KEY, 'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-16khz-16bit-mono-pcm', 'User-Agent': 'ssz-theory-draft'})
    data, ms = trim(urllib.request.urlopen(req, timeout=60).read())
    open(f'{OUT}/{name}', 'wb').write(data)
    print(name, voice, text, f'{ms:.0f} ms', flush=True)
    time.sleep(0.5)
