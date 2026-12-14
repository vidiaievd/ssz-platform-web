"""Build the pronunciation theory page: public/pronunciation-theory/<version>/<locale>.html + audio/*.mp3 + fonts/.

Plan 91-pronunciation, Ф6. The approved HTML/JS is the only renderer: one shell (src/shell.html: CSS, JS; the
JS strings come from src/strings/<locale>.json), one page per language (src/pages/<locale>.html: seven <main>
tabs). The web shows a page in an iframe, VoxOrd in a WebView, both from this output.

    python3 -I pronunciation-theory/scripts/build.py           # build, replace the old version, write the constant
    python3 -I pronunciation-theory/scripts/build.py --check   # build in memory; fail if the committed version is stale

Needs python3 with numpy and ffmpeg (libmp3lame). No dev stand: the clips, strips and F0 lines are already in
audio/ (scripts/synth*.py, strips.py, analyse.py made them against the stand).

Checks (a failure stops the build):
- every language carries the ru page's hooks tab by tab (ids, data-w, data-a, …) and every ru string key, so a
  translation may reorder words but never lose a button;
- every word a page names has a clip, every accent clip (`data-a`) a file, every strip (`data-f`) its data.

Per toneme word: its F0 curve (semitones from the clip's median, 10 ms), the stressed and the post-tonic vowel,
and the two points the toneme measure reads (onset 20-60 ms into the stressed vowel, the post-tonic vowel's
median) — the dots of the picture. Also makes the two ideal hums (i_t1, i_t2) the schematic drawings show.

Audio: the WAV masters stay in audio/; the page gets mp3 (48 kb/s, 16 kHz mono, ≈ 5× smaller). Chromium drops
the LAME encoder delay (measured 14.12: decodeAudioData length and onset equal to the WAV's, 0 ms lag), so the
strips and F0 lines, timed on the WAV, stay in step with the cursor. ffmpeg runs file to file in build-cache/
(the snap ffmpeg cannot write to a pipe here); an mp3 is reused while its WAV's hash is the same.

Version = the first 10 hex of a hash over the output (paths and bytes) and the atom table: a new build is a new
path, so every file may be cached forever. The old version directory is removed; the version goes to
src/features/pronunciation-theory/version.ts and to index.json beside the pages (VoxOrd's sync reads it).

Atom → tab (src/atoms.json): which tab explains a sound atom of the platform (`nb:kj` → `konsonanter`); a sound tile
and a sound card open the theory there. It goes to the constant and to index.json with each language's tab names,
so the web and VoxOrd read one table.
"""
import hashlib, io, json, os, re, shutil, statistics, subprocess, sys, wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WEB = os.path.dirname(ROOT)
AUD = f'{ROOT}/audio'
SRC = f'{ROOT}/src'
CACHE = f'{ROOT}/build-cache'
PUBLIC = f'{WEB}/public/pronunciation-theory'
VERSION_TS = f'{WEB}/src/features/pronunciation-theory/version.ts'
RATE = 16000
VOWELS = set('aeiouyøæåɑɛɪʊʉœʏɔəɐɒʌ')

SYL = {
    'bønder': 'bøn|der', 'bønner': 'bøn|ner', 'fisken': 'fis|ken', 'fisker': 'fis|ker', 'hesten': 'hes|ten',
    'hester': 'hes|ter', 'hjemmet': 'hjem|met', 'skolen': 'sko|len', 'skole': 'sko|le', 'dagen': 'da|gen',
    'gutten': 'gut|ten', 'kaffe': 'kaf|fe', 'onkel': 'on|kel', 'vinter': 'vin|ter', 'kino': 'ki|no',
    'sitter': 'sit|ter', 'sover': 'so|ver', 'sykkel': 'syk|kel', 'middag': 'mid|dag', 'mannen': 'man|nen',
    'føtter': 'føt|ter', 'synger': 'syn|ger', 'lampe': 'lam|pe', 'søster': 'søs|ter', 'mamma': 'mam|ma',
    'jenta': 'jen|ta', 'kaster': 'kas|ter', 'fiske': 'fis|ke', 'sove': 'so|ve', 'stoler': 'sto|ler',
    'stolen': 'sto|len',
}
# Ideal melodies, semitones from 160 Hz: (start ms, end ms, from st, to st) per stretch; loud = syllable.
IDEAL = {
    't1': [(0, 260, -1.0, -2.0, 1.0), (260, 330, -2.0, 1.5, 0.25), (330, 650, 1.5, 6.0, 1.0)],
    't2': [(0, 260, 5.0, 0.5, 1.0), (260, 330, 0.5, -2.5, 0.25), (330, 480, -2.5, -2.5, 1.0), (480, 650, -2.5, 2.5, 1.0)],
}

TABS = ['vokaler', 'trykklett', 'diftonger', 'konsonanter', 'kjente', 'lesing', 'tonemer']
LOCALES = ['ru', 'uk', 'nb', 'en']
AUDIO_BASE = 'audio/'
# What the page's script finds by attribute: the same set in every language, tab by tab.
HOOKS = re.compile(r'\s(id|data-w|data-a|data-f|data-s|data-k|data-pairs|data-v|data-h|data-i|data-word|data-key|data-group)="([^"]*)"')
MP3 = ['-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-ac', '1', '-ar', str(RATE),
       '-c:a', 'libmp3lame', '-b:a', '48k']


def tab_hooks(page):
    out = {}
    for m in re.finditer(r'<main id="([a-z]+)"[^>]*>(.*?)</main>', page, re.S):
        out[m.group(1)] = sorted(f'{a}={v}' for a, v in HOOKS.findall(m.group(2)))
    return out


def check_locales(pages, strings):
    """Every language carries the ru page's hooks tab by tab and every ru string key."""
    if sorted(pages) != sorted(LOCALES):
        sys.exit(f'pages: {sorted(pages)}, expected {sorted(LOCALES)}')
    base = tab_hooks(pages['ru'])
    if sorted(base) != sorted(TABS):
        sys.exit(f'ru tabs: {sorted(base)}')

    def keys(x, pre=''):
        if isinstance(x, dict):
            return {k2 for k, v in x.items() for k2 in keys(v, f'{pre}{k}.')} | {pre.rstrip('.')}
        return {pre.rstrip('.')}
    base_keys = keys(strings['ru'])
    bad = []
    for loc, page in pages.items():
        hooks = tab_hooks(page)
        for tab in TABS:
            a, b = base.get(tab, []), hooks.get(tab, [])
            if a != b:
                extra = sorted(set(b) - set(a))[:5]
                lost = sorted(set(a) - set(b))[:5]
                bad.append(f'{loc} #{tab}: missing {lost} extra {extra} (count {len(b)} vs {len(a)})')
        if loc not in strings:
            bad.append(f'{loc}: no strings')
        elif keys(strings[loc]) != base_keys:
            bad.append(f'{loc} strings: missing {sorted(base_keys - keys(strings[loc]))[:8]} extra {sorted(keys(strings[loc]) - base_keys)[:8]}')
        elif strings[loc]['lang'] != loc:
            bad.append(f'{loc}: lang is {strings[loc]["lang"]}')
    if bad:
        sys.exit('locales differ:\n' + '\n'.join(bad))


def wav_of(pcm):
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(np.clip(np.round(pcm), -32768, 32767).astype('<i2').tobytes())
    return out.getvalue()


def ideal_hum(parts):
    total = parts[-1][1]
    t = np.arange(int(total * RATE / 1000)) / RATE * 1000
    st = np.zeros_like(t); amp = np.zeros_like(t)
    for a, b, s0, s1, loud in parts:
        m = (t >= a) & (t < b)
        st[m] = s0 + (s1 - s0) * (t[m] - a) / (b - a)
        amp[m] = loud
    # 25 ms smoothing of the loudness: legato "mm-mm", no clicks; fade in and out.
    k = int(0.025 * RATE)
    amp = np.convolve(amp, np.ones(k) / k, mode='same')
    fade = int(0.03 * RATE)
    amp[:fade] *= np.linspace(0, 1, fade); amp[-fade:] *= np.linspace(1, 0, fade)
    f0 = 160 * 2 ** (st / 12)
    phase = 2 * np.pi * np.cumsum(f0) / RATE
    sig = sum((0.55 ** (n - 1)) * np.sin(n * phase) for n in range(1, 7)) * amp
    return sig / np.max(np.abs(sig)) * 0.7 * 32767


def dots(e):
    s = e['sounds']
    vs = [i for i, x in enumerate(s) if any(c in VOWELS for c in x['symbol'])]
    if len(vs) < 2:
        return None
    v0, v1 = s[vs[0]], s[vs[1]]
    pts, step = e['pitch']['points'], e['pitch']['stepMs']

    def voiced(a, b):
        return [v for k, v in enumerate(pts) if v is not None and a <= k * step < b]

    on = voiced(v0['startMs'] + 20, v0['startMs'] + 60) or voiced(v0['startMs'] + 20, v0['startMs'] + 100)[:4]
    post = voiced(v1['startMs'], v1['startMs'] + v1['durationMs'] + 30)
    if not on or not post:
        return None
    return {
        'v': [[v0['startMs'], v0['durationMs']], [v1['startMs'], v1['durationMs']]],
        'on': round(statistics.median(on), 2),
        'po': round(statistics.median(post), 2),
    }


def mp3_of(wav_bytes):
    """The mp3 of a WAV, through build-cache/ (keyed by the WAV's hash)."""
    key = hashlib.sha256(wav_bytes).hexdigest()[:20]
    out = f'{CACHE}/mp3/{key}.mp3'
    if not os.path.exists(out):
        os.makedirs(f'{CACHE}/mp3', exist_ok=True)
        src = f'{CACHE}/in.wav'
        open(src, 'wb').write(wav_bytes)
        r = subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', src, *MP3, f'{out}.tmp.mp3'],
                           capture_output=True, text=True)
        if r.returncode or not os.path.exists(f'{out}.tmp.mp3') or os.path.getsize(f'{out}.tmp.mp3') < 200:
            sys.exit(f'ffmpeg failed ({r.returncode}): {r.stderr.strip()}')
        os.replace(f'{out}.tmp.mp3', out)
    return open(out, 'rb').read()


ATOM = re.compile(r'^[a-z]{2,3}:[a-z_]+$')


def load_atoms():
    atoms = json.load(open(f'{SRC}/atoms.json'))
    bad = [f'{k} → {v}' for k, v in atoms.items() if not ATOM.match(k) or v not in TABS]
    if bad:
        sys.exit('atoms.json: ' + ', '.join(bad))
    return dict(sorted(atoms.items()))


def build():
    """Everything the version directory holds: {relative path: bytes}."""
    analysis = json.load(open(f'{AUD}/analysis.json'))
    manifest = json.load(open(f'{AUD}/manifest.json'))
    used = set()
    words = {}
    for w, e in analysis['words'].items():
        if not e.get('file') or w not in SYL or not e.get('sounds'):
            continue
        d = dots(e)
        if d is None:
            print('no dots', w); continue
        if (d['on'] - d['po'] > 0) != (e['tone'] == 2):
            print('dots disagree with the toneme', w, d); continue
        words[w] = {
            'f': e['file'], 'h': e.get('hum'), 't': e['tone'], 'd': e['durMs'], 's': e['pitch']['stepMs'],
            'p': [None if x is None else round(x, 1) for x in e['pitch']['points']], 'y': SYL[w].split('|'), **d,
        }
        used.update(x for x in (e['file'], e.get('hum')) if x)
    plain = {w: e['file'] for w, e in manifest['words'].items() if e.get('file') and w not in words}
    used.update(plain.values())
    frames = {w: e['file'] for w, e in analysis['frames'].items()}
    used.update(frames.values())
    hums = {f'i_{key}.wav': wav_of(ideal_hum(parts)) for key, parts in IDEAL.items()}
    shell = open(f'{SRC}/shell.html').read()
    pages = {loc: open(f'{SRC}/pages/{loc}.html').read() for loc in sorted(f[:-5] for f in os.listdir(f'{SRC}/pages') if f.endswith('.html'))}
    strings = {loc: json.load(open(f'{SRC}/strings/{loc}.json')) for loc in pages}
    check_locales(pages, strings)
    tpl = pages['ru']
    # Accent clips and strips are named by the pages themselves (the same set in every language).
    accent = set(re.findall(r'data-a="([^"]+\.wav)"', tpl)) | set(re.findall(r"'([ru]_[^']+\.wav)'", shell))
    strip_files = set(re.findall(r'data-f="([^"]+\.wav)"', tpl))
    strips = json.load(open(f'{AUD}/strips.json')) if os.path.exists(f'{AUD}/strips.json') else {}
    named = set(re.findall(r'data-w="([^"]+)"', tpl)) | {w for p in re.findall(r'data-pairs="([^"]+)"', tpl)
                                                          for pair in p.split(';') for w in pair.split(',')}
    missing = sorted(w for w in named if w not in words and w not in plain)
    missing += sorted(f for f in accent | strip_files | used if not os.path.exists(f'{AUD}/{f}'))
    missing += sorted(f'strip {f}' for f in strip_files if f not in strips)
    if missing:
        sys.exit('missing: ' + ', '.join(missing))
    used.update(accent)
    strips = {f: strips[f] for f in sorted(strip_files)}  # sorted: a set's order changes run to run
    allp = [x for e in words.values() for x in e['p'] if x is not None]
    print('words', len(words), 'plain', len(plain), 'frames', len(frames), 'semitones', min(allp), max(allp))
    data = {'words': words, 'plain': plain, 'frames': frames, 'strips': strips,
            'ideal': {k: {'f': f'i_{k}.wav', 'parts': v} for k, v in IDEAL.items()}}
    # The staff's range: the curves' own extremes (a semitone of air), so no line is cut.
    lo, hi = int(np.floor(min(allp))) - 1, int(np.ceil(max(allp))) + 1
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    out = {}
    for loc in LOCALES:
        L = strings[loc]
        nav = ''.join(f'<a href="#{k}" id="tab-{k}">{L["tabs"][k]}</a>' for k in TABS)
        html = (shell
                .replace('__PAGE__', pages[loc].rstrip('\n'))
                .replace('__NAV__', nav).replace('__NAV_LABEL__', L['navLabel'])
                .replace('__TITLE__', L['title']).replace('__LANG__', L['lang']).replace('__FOOTER__', L['footer'])
                .replace('__AUDIO__', AUDIO_BASE)
                .replace('__DATA__', dump(data)).replace('__L__', dump(L['js']))
                .replace('__LO__', str(lo)).replace('__HI__', str(hi)))
        left = re.findall(r'__[A-Z]+__', html)
        if left:
            sys.exit(f'{loc}: placeholders left: {sorted(set(left))}')
        # The page plays mp3: every clip name it carries (attributes, data, the shell's accent lists).
        html = re.sub(r'(?<=\w)\.wav\b', '.mp3', html)
        if '.wav' in html:
            sys.exit(f'{loc}: a .wav name left')
        out[f'{loc}.html'] = html.encode()
    for name in sorted(used):
        out[f'audio/{name[:-4]}.mp3'] = mp3_of(open(f'{AUD}/{name}', 'rb').read())
    for name, wav in hums.items():
        out[f'audio/{name[:-4]}.mp3'] = mp3_of(wav)
    for name in sorted(os.listdir(f'{ROOT}/fonts')):
        out[f'fonts/{name}'] = open(f'{ROOT}/fonts/{name}', 'rb').read()
    names = {loc: {'title': strings[loc]['title'], 'tabs': {k: strings[loc]['tabs'][k] for k in TABS}} for loc in LOCALES}
    return out, names


def version_of(files, atoms):
    h = hashlib.sha256()
    for path in sorted(files):
        h.update(path.encode() + b'\0' + hashlib.sha256(files[path]).digest())
    h.update(b'atoms\0' + json.dumps(atoms, sort_keys=True).encode())
    return h.hexdigest()[:10]


def ts_obj(x, pad='  '):
    """A prettier-shaped TS literal: single quotes, trailing commas, one key per line."""
    if isinstance(x, dict):
        key = lambda k: k if re.match(r'^[A-Za-z_$][\w$]*$', k) else ts_str(k)
        inner = ''.join(f'{pad}{key(k)}: {ts_obj(v, pad + "  ")},\n' for k, v in x.items())
        return '{\n' + inner + pad[:-2] + '}'
    return ts_str(x)


def ts_str(s):
    return "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"


def committed_version():
    m = re.search(r"PRONUNCIATION_THEORY_VERSION = '([0-9a-f]+)'", open(VERSION_TS).read()) if os.path.exists(VERSION_TS) else None
    return m.group(1) if m else None


def main():
    atoms = load_atoms()
    files, names = build()
    version = version_of(files, atoms)
    size = sum(len(b) for b in files.values())
    print(f'version {version}: {len(files)} files, {size / 1e6:.2f} MB')
    if '--check' in sys.argv[1:]:
        now = committed_version()
        if now != version:
            sys.exit(f'stale: committed {now}, sources build {version} — run scripts/build.py')
        print('up to date')
        return
    os.makedirs(PUBLIC, exist_ok=True)
    for old in os.listdir(PUBLIC):
        if old != version:
            shutil.rmtree(f'{PUBLIC}/{old}')
    target = f'{PUBLIC}/{version}'
    if os.path.exists(target):
        shutil.rmtree(target)
    for path, body in files.items():
        os.makedirs(os.path.dirname(f'{target}/{path}'), exist_ok=True)
        open(f'{target}/{path}', 'wb').write(body)
    index = {'version': version, 'locales': LOCALES, 'tabs': TABS, 'names': names, 'atomTabs': atoms, 'files': sorted(files)}
    open(f'{target}/index.json', 'w').write(json.dumps(index, ensure_ascii=False, indent=1) + '\n')
    os.makedirs(os.path.dirname(VERSION_TS), exist_ok=True)
    open(VERSION_TS, 'w').write(
        '// Written by pronunciation-theory/scripts/build.py — do not edit by hand.\n'
        '// The pages live at /pronunciation-theory/<version>/<locale>.html; a new build is a new path.\n'
        f"export const PRONUNCIATION_THEORY_VERSION = '{version}';\n"
        f"export const PRONUNCIATION_THEORY_LOCALES = [{', '.join(repr(x) for x in LOCALES)}] as const;\n"
        f"export const PRONUNCIATION_THEORY_TABS = [{', '.join(repr(x) for x in TABS)}] as const;\n"
        '/** Which tab explains a sound atom (src/atoms.json). */\n'
        f"export const PRONUNCIATION_THEORY_ATOM_TABS: Record<string, (typeof PRONUNCIATION_THEORY_TABS)[number]> = {ts_obj(atoms)};\n"
        '/** The page title and tab names of each language (src/strings/<locale>.json). */\n'
        f"export const PRONUNCIATION_THEORY_NAMES = {ts_obj(names)} as const;\n")
    print('written', os.path.relpath(target, WEB), 'and', os.path.relpath(VERSION_TS, WEB))


main()
