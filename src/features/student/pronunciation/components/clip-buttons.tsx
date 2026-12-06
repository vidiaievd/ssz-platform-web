'use client';

import { Volume2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import type { ReferenceClip } from '../types';

const buttonClass =
  'inline-flex items-center gap-1.5 rounded-full border border-(--ssz-border-strong) px-3 py-1.5 text-sm font-medium text-(--ssz-text-primary) hover:bg-(--ssz-bg-hover)';

/**
 * The model's reading of each word of the step — the word in its carrier frame — one button per
 * clip, and beside it «Слово», the word alone, when it has a reference (platform plan 91, П-23).
 * Starting one silences the other.
 */
export function ClipButtons({
  clips,
  wordClips = {},
}: {
  clips: readonly ReferenceClip[];
  /** Word → link of the word alone (`useWordClips`). */
  wordClips?: Readonly<Record<string, string>>;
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

  function play(id: string, url: string) {
    audio.current?.pause();
    const el = new Audio(url);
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
        const alone = wordClips[clip.word];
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
            {alone !== undefined && (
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
          </div>
        );
      })}
    </div>
  );
}
