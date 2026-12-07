'use client';

import { useTranslations } from 'next-intl';

import type { FeedbackWord } from '@/features/student/precheck';
import { DualWave, type WaveTrack } from '@/features/student/pronunciation-trainer/dual-wave';
import {
  useWavePlayer,
  type WaveClip,
  type WavePlayerDeps,
} from '@/features/student/pronunciation-trainer/use-wave-player';
import {
  heardWord,
  matchingMark,
  referenceMarks,
  sharedScaleMs,
  slicePeaks,
  soundSpan,
  type SoundMark,
} from '@/features/student/pronunciation-trainer/waves';

import type { TakeEnvelope } from '../types';
import type { TakeRecording } from '../use-sound-session';
import type { WordReference } from '../use-word-clips';

/*
 * The word alone ↔ my take, after a verdict (plan 91, П-24) — VoxOrd's `TakeComparison`.
 *
 * The reading trainer's two waves (plan 95), as they are: above, the word alone (П-23) with its
 * sounds on its time axis; below, the learner's take cut to the word practised (the take is a whole
 * carrier frame — `heardWord` finds the word in what Azure timed), its sounds named and the weak
 * ones banded. A click on a wave plays it; a click on a sound plays that sound in the word alone,
 * then in the take. The toneme is not drawn here: its verdict has the two melodies.
 *
 * The take's wave is the verdict's envelope (10 ms frames, 1.8-107, 1.8-121) when the engine sent one: media's
 * 100 peaks of a 4–5 s take leave the word a dozen bars against the word alone's hundred. Both are
 * on the axis of the whole recording, so the word is cut out of either by the same span.
 */

export interface TakeComparisonProps {
  /** The take in this page; null — the verdict came back after leaving (1.8-103). */
  recording: TakeRecording | null;
  reference: WordReference | null;
  /** What the take's review timed. */
  words: readonly FeedbackWord[];
  /** The verdict's loudness of the take; null or absent — media's peaks. */
  envelope?: TakeEnvelope | null;
  /** For tests. */
  playerDeps?: WavePlayerDeps;
}

export function TakeComparison({ recording, reference, words, envelope = null, playerDeps }: TakeComparisonProps) {
  const t = useTranslations('Pronunciation.compare');
  const player = useWavePlayer(playerDeps);

  const mine = recording !== null && recording.totalMs > 0 ? recording : null;
  if (reference === null && mine === null) return null;

  const heard =
    mine !== null && mine.word !== null ? heardWord(words, mine.word, mine.totalMs) : null;
  const span = heard?.span ?? { fromMs: 0, toMs: mine?.totalMs ?? 0 };
  const refMarks = referenceMarks(reference?.sounds ?? null);
  const tryMarks = heard?.marks ?? [];

  const refTrack: WaveTrack | null =
    reference === null
      ? null
      : {
          key: 'reference',
          label: t('reference'),
          peaks: reference.peaks,
          lengthMs: reference.durationMs,
          marks: refMarks,
        };
  const tryTrack: WaveTrack | null =
    mine === null
      ? null
      : {
          key: 'try',
          label: t('yours'),
          peaks:
            envelope !== null
              ? slicePeaks(envelope.levels, envelope.levels.length * envelope.stepMs, span)
              : slicePeaks(mine.peaks, mine.totalMs, span),
          lengthMs: span.toMs - span.fromMs,
          marks: tryMarks,
        };
  const scaleMs = sharedScaleMs(refTrack?.lengthMs, tryTrack?.lengthMs);

  function playWave(key: string) {
    if (player.key === key) {
      player.stop();
      return;
    }
    if (key === 'reference' && reference !== null) {
      player.play({ key, url: reference.clipUrl, speed: 1 });
    } else if (key === 'try' && mine !== null) {
      player.play({ key, url: mine.url, fromMs: span.fromMs, toMs: span.toMs, speed: 1 });
    }
  }

  /** The sound in the word alone, then in the take; whichever has it. No cursor: it is a sliver. */
  function playSound(trackKey: string, mark: SoundMark) {
    const refMark = trackKey === 'reference' ? mark : matchingMark(tryMarks, mark, refMarks);
    const tryMark = trackKey === 'try' ? mark : matchingMark(refMarks, mark, tryMarks);
    const plays: WaveClip[] = [];
    if (refMark !== null && reference !== null) {
      plays.push({
        key: 'reference-sound',
        url: reference.clipUrl,
        speed: 1,
        ...soundSpan(refMark, 0, reference.durationMs),
      });
    }
    if (tryMark !== null && mine !== null) {
      plays.push({
        key: 'try-sound',
        url: mine.url,
        speed: 1,
        ...soundSpan(tryMark, span.fromMs, span.toMs - span.fromMs),
      });
    }
    const [first, second] = plays;
    if (first === undefined) return;
    player.play(second === undefined ? first : { ...first, onEnd: () => player.play(second) });
  }

  const sounds = refMarks.length > 0 || tryMarks.length > 0;
  return (
    <div className="flex flex-col gap-1.5" data-testid="take-comparison">
      <DualWave
        reference={refTrack}
        attempt={tryTrack}
        scaleMs={scaleMs}
        playing={player.key}
        position={player.position}
        onPlay={playWave}
        onPlaySound={sounds ? playSound : undefined}
      />
      {/* A step without a word alone plays a sound in the take only: say so. */}
      <p className="m-0 text-xs text-(--ssz-text-muted)">
        {t(refMarks.length > 0 ? 'hintSounds' : sounds ? 'hintSoundsMine' : 'hint')}
      </p>
    </div>
  );
}
