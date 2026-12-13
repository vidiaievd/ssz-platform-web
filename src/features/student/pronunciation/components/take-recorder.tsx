'use client';

import { Mic, Square } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Meter } from '@/features/student/exercises/runner/read-aloud-parts';

import type { TakeRecorder as TakeRecorderState } from '../use-take-recorder';

/** After this long a take is being explained by the model, not only heard (plan 91, 1.8-44). */
const LONG_HEARING_MS = 5000;

export interface TakeRecorderProps {
  /** A take is being heard; the button waits. */
  sending: boolean;
  /** The session's microphone (`useTakeRecorder`): it outlives the step, the button does not. */
  recorder: TakeRecorderState;
}

/**
 * The button that records a take (plan 86, step 16.3) and, while it records, the sign that the
 * page is listening (plan 91, П-24): the level meter of `read_aloud`, a pulsing dot and «Speak»
 * until voice is heard, «Listening…» after. The take stops by itself after the frame; the
 * button still stops it by hand.
 */
export function TakeRecorder({ sending, recorder }: TakeRecorderProps) {
  const t = useTranslations('Pronunciation.record');
  const [long, setLong] = useState(false);
  const { recording, heard, levels, mic, silent } = recorder;

  // A miss explained by the model takes 10–20 s; «checking…» alone reads as stuck.
  useEffect(() => {
    if (!sending) return;
    const timer = setTimeout(() => setLong(true), LONG_HEARING_MS);
    return () => {
      clearTimeout(timer);
      setLong(false);
    };
  }, [sending]);

  return (
    <div className="flex flex-col gap-2">
      {recording && (
        <div className="flex flex-col gap-2" data-testid="take-listening">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 animate-pulse rounded-full bg-(--ssz-color-error-500)"
            />
            <span aria-live="polite" className="text-sm font-medium text-(--ssz-text-primary)">
              {heard ? t('listening') : t('speak')}
            </span>
          </div>
          <Meter levels={levels} tone="live" />
          <span className="text-xs text-(--ssz-text-muted)">{t('autoStop')}</span>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={sending}
          onClick={recording ? () => void recorder.end() : () => void recorder.begin()}
          aria-pressed={recording}
          className="inline-flex items-center gap-2 rounded-full bg-(--ssz-color-primary-600) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--ssz-color-primary-700) disabled:opacity-50"
        >
          {recording ? (
            <Square aria-hidden className="h-4 w-4 fill-current" />
          ) : (
            <Mic aria-hidden className="h-4 w-4" />
          )}
          {recording ? t('stop') : t('record')}
        </button>
        <span role="status" className="text-sm text-(--ssz-text-muted)">
          {recording ? t('recording') : sending ? t(long ? 'hearingLong' : 'hearing') : ''}
        </span>
      </div>
      {silent && !recording && (
        <p role="alert" className="text-sm text-(--ssz-text-secondary)">
          {t('nothingHeard')}
        </p>
      )}
      {mic !== null && (
        <p role="alert" className="text-sm text-(--ssz-text-secondary)">
          {t(`mic.${mic}`)}
        </p>
      )}
    </div>
  );
}
