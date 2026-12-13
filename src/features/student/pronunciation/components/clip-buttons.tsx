'use client';

import { Volume2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import type { ReferenceClip } from '../types';

/** The word alone said slower, as the trainer's «0.75×». */
const SLOW_RATE = 0.75;

const buttonClass =
  'inline-flex items-center gap-1.5 rounded-full border border-(--ssz-border-strong) px-3 py-1.5 text-sm font-medium text-(--ssz-text-primary) hover:bg-(--ssz-bg-hover)';

/**
 * The model's reading of each word of the step, one button per clip. A framed step (the toneme) has
 * the word in its carrier frame, and beside it «Слово», the word alone, when it has a reference
 * (platform plan 91, П-23); a step said alone (plan 91, Ф5 / F1) has the word alone as its clip, and
 * «Медленно» slows that clip. Starting one silences the other.
 */
export function ClipButtons({
  clips,
  wordClips = {},
  slowAllowed = false,
  framed = true,
}: {
  clips: readonly ReferenceClip[];
  /** Word → link of the word alone (`useWordClips`). */
  wordClips?: Readonly<Record<string, string>>;
  /** «Slowly» beside «Word» — not on a step of length or toneme, where the speed is the lesson (plan 91, Ф4 / F3b). */
  slowAllowed?: boolean;
  /** The clips are the word in its carrier frame; false — the word alone, so no «Слово» beside it. */
  framed?: boolean;
}) {
  const t = useTranslations('Pronunciation.step');
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
    },
    [],
  );

  if (clips.length === 0) return <p className="text-sm text-(--ssz-text-muted)">{t('noClip')}</p>;

  function play(id: string, url: string, rate = 1) {
    audio.current?.pause();
    const el = new Audio(url);
    el.playbackRate = rate;
    audio.current = el;
    setPlaying(id);
    const done = () => setPlaying((p) => (p === id ? null : p));
    el.addEventListener('ended', done);
    el.addEventListener('error', done);
    void el.play().catch(done);
  }

  return (
    <div className="flex flex-col gap-2">
      {clips.map((clip) => {
        // A clip of the word alone is itself what «Слово» would play.
        const alone = framed ? wordClips[clip.word] : clip.url;
        const aloneId = `alone:${clip.word}`;
        return (
          <div key={clip.word} className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => play(clip.word, clip.url)}
              aria-label={`${t('listen')}: ${clip.word}`}
              className={buttonClass}
            >
              <Volume2 aria-hidden className="h-4 w-4" />
              {/* One clip is the step's carrier frame — «Listen»; a pair names its words (as VoxOrd). */}
              {playing === clip.word ? t('playing') : clips.length === 1 ? t('listen') : clip.word}
            </button>
            {alone !== undefined && framed && (
              <button
                type="button"
                onClick={() => play(aloneId, alone)}
                aria-label={t('wordAloneLabel', { word: clip.word })}
                className={buttonClass}
              >
                <Volume2 aria-hidden className="h-4 w-4" />
                {playing === aloneId ? t('playing') : t('wordAlone')}
              </button>
            )}
            {alone !== undefined && slowAllowed && (
              <button
                type="button"
                onClick={() => play(`slow:${clip.word}`, alone, SLOW_RATE)}
                aria-label={t('slowLabel', { word: clip.word })}
                className={buttonClass}
              >
                <Volume2 aria-hidden className="h-4 w-4" />
                {playing === `slow:${clip.word}` ? t('playing') : t('slow')}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
