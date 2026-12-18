# Pronunciation theory pages

The seven-tab theory of Norwegian pronunciation (vowels, unstressed syllables, diphthongs, new consonants, familiar
consonants, reading, tonemes) in four languages — ru, uk, nb, en. Plan `docs/plan/91-pronunciation.md`, phases Ф1
(texts) and Ф6 (in the product).

The approved HTML/JS page is the only renderer. The web opens it in an iframe of the theory pop-up, VoxOrd in a
WebView (its sync script copies the build into the APK's assets) — both from the same build output.

## Layout

| Path | What |
|---|---|
| `src/shell.html` | CSS + JS of the page; no human-language text in the JS — it reads `L` (`__L__`) |
| `src/pages/<locale>.html` | the seven `<main>` tabs of one language |
| `src/strings/<locale>.json` | tab names, title, footer and the JS strings (`js`) of one language |
| `src/atoms.json` | which tab explains a sound atom of the platform (`nb:kj` → `konsonanter`): sound tiles and cards open the theory there |
| `audio/*.wav` | masters: words, accent clips (`r_` / `u_`), letters, phrases, hums; 16 kHz mono |
| `audio/manifest.json`, `analysis.json`, `strips.json` | which word has which clip; F0 lines of the toneme words; sound strips |
| `fonts/` | Onest (SIL OFL 1.1, `OFL.txt`): cyrillic, latin, latin-ext — no request to Google |
| `scripts/build.py` | the build (below) |
| `scripts/robot.mjs` | the browser check of the built pages |
| `scripts/synth*.py`, `tts_nb.py`, `accent.py`, `carrier_cut.py`, `strips.py`, `analyse.py`, `plot.py` | making and measuring clips — need the dev stand |

## Build

```sh
python3 -I pronunciation-theory/scripts/build.py           # writes public/pronunciation-theory/<version>/ and the constant
python3 -I pronunciation-theory/scripts/build.py --check   # fails when the committed build is older than the sources
node pronunciation-theory/scripts/robot.mjs <shots dir> [ru,uk,nb,en] [tab,tab]
```

Needs python3 with numpy and ffmpeg with libmp3lame; mp3s are cached in `build-cache/` (not in git) by the WAV's hash.
Output: `public/pronunciation-theory/<version>/{ru,uk,nb,en}.html`, `audio/*.mp3`, `fonts/`, `index.json`; the version
(hash of the output and the atom table) also goes to `src/features/pronunciation-theory/version.ts`, with the atom → tab
table and every language's title and tab names; `index.json` carries the same (`atomTabs`, `names`) for VoxOrd.
A new build is a new path, the old one is removed; Next serves the folder with `Cache-Control: immutable` (`next.config.ts`) and `src/proxy.ts` leaves it alone.
Commit the sources, the output and the constant together.

The page takes `?theme=light|dark` (the app's theme; without it the system's) and `#<tab>` (`vokaler`, `trykklett`,
`diftonger`, `konsonanter`, `kjente`, `lesing`, `tonemer`). In the web it opens only through
`@/features/pronunciation-theory` (`TheoryButton`, `useTheory`) — a pop-up with the page in an iframe.

The build stops when a language lacks a hook of the ru page in some tab (`id`, `data-w`, `data-a`, `data-f`, `data-s`,
`data-k`, `data-pairs`, `data-v`, `data-h`, `data-i`, `data-word`, `data-key`, `data-group`) or a ru string key, when a word
a page names has no clip, an accent clip no file, a strip no data. Translate a page whole and keep its markup: words may
change order inside a sentence, the set of buttons may not.

## Rules of the texts

- The mistakes are those of Russian and Ukrainian speakers, in every language: the accent buttons are read by ru-RU /
  uk-UA voices. uk and ru name the sounds by their letters; nb and en by IPA with the letter in «» where it helps
  (`js.vr` / `js.cg` — the grey sounds of the maps — are IPA there).
- The marks «scored» / «compare by ear» follow research R2 (plan §2.3): scored on some words — h, clear l, o as [u];
  compare by ear — long e (length only is scored), ng, aspiration, final voiced consonants, s, palatalisation, akanye,
  silent letters.
- The examples are synthesised (Azure voices Finn → Pernille → Iselin) and checked by recognition and the NB Uttale
  lexicon; a toneme-2 word goes in only after `checkTone` (`synth_extra.py … tone`).

## Making clips (dev stand: ai-service :3010, whisper sidecar :8001)

`TOKEN=$(docker exec infrastructure-ai-service-1 printenv INTERNAL_SERVICE_TOKEN)`, then from `pronunciation-theory/`:

- `python3 -I scripts/synth_extra.py audio "$TOKEN" "word1,word2" [tone]` — add words (with `tone` for toneme 2);
- `python3 -I scripts/tts_nb.py audio '[["p_har_du.wav","har du","har du"]]'` — phrases and letter names (Azure TTS direct);
- `python3 -I scripts/accent.py audio '[["r_word.wav","ru-RU-DmitryNeural","кири́ллица"]]'` — an accent clip (stress mark U+0301);
- `python3 -I scripts/strips.py audio w_pen.wav w_penn.wav …` — sound strips (always the full list: the file is rewritten);
- `python3 -I scripts/analyse.py audio "$TOKEN"` — toneme words again with `checkTone`, F0 lines, hums.

More on synthesis and its traps: `docs/plan/91-pronunciation-drafts/README.md` (outside git).
