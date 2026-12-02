'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSrsDue } from '../../api/use-srs-due';
import { useSrsSessionStore } from '../../stores/srs-session-store';
import { SrsEntry } from './entry';
import { SrsSession } from './session';
import { SessionSummary } from './summary';

/* ── Loading skeleton ───────────────────────────────────────────────── */
function SrsLoadingSkeleton() {
  return (
    <div
      className="flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center px-4"
      aria-busy="true"
      aria-label="Loading…"
    >
      <div className="w-full max-w-[34rem] space-y-6">
        <Skeleton className="mx-auto h-8 w-36 rounded-full" />
        <Skeleton className="mx-auto h-16 w-24" />
        <Skeleton className="h-4 w-48 mx-auto" />
        <Skeleton className="h-11 w-full rounded-[var(--ssz-radius-md)]" />
        <div className="flex gap-2">
          <Skeleton className="h-10 flex-1 rounded-[var(--ssz-radius-md)]" />
          <Skeleton className="h-10 flex-1 rounded-[var(--ssz-radius-md)]" />
        </div>
      </div>
    </div>
  );
}

/* ── Error state ────────────────────────────────────────────────────── */
interface SrsErrorProps {
  onRetry: () => void;
}
function SrsError({ onRetry }: SrsErrorProps) {
  const t = useTranslations('Srs');
  return (
    <div
      className="flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center gap-4 px-4 text-center"
      role="alert"
    >
      <AlertTriangle className="h-10 w-10 text-[var(--ssz-color-error-500)]" aria-hidden />
      <div className="space-y-1">
        <p className="font-semibold text-[var(--ssz-text-primary)]">{t('error.title')}</p>
        <p className="text-sm text-[var(--ssz-text-secondary)]">{t('error.body')}</p>
      </div>
      <Button variant="outline" onClick={onRetry}>
        <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
        {t('error.retry')}
      </Button>
    </div>
  );
}

/* ── Main SRS page ──────────────────────────────────────────────────── */
export function SrsPage() {
  // The exercises to repeat are listed by name here (plan 96, П-17).
  const { data, isLoading, isError, refetch } = useSrsDue({ withTitles: true });
  const { phase, seed, startSession } = useSrsSessionStore();

  /* Seed the store once data arrives */
  useEffect(() => {
    if (!data) return;
    seed({
      // The due queue is the user's global one and mixes exercise and gap cards in
      // (`/srs/due` has no content-type filter); only vocabulary cards whose
      // content the server resolved can be rendered as a word card. Exercises are
      // listed beside the session (`data.exercises`), each opening on its own page.
      cards: data.cards.filter((c) => c.contentType === 'VOCABULARY_WORD' && !!c.front),
      dailyLimit: data.dailyLimit,
    });
    // Re-seed when the due data changes (refetch after a review, window focus) and when
    // the page returns to the entry screen; the store ignores it during a session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, phase]);

  if (isLoading) return <SrsLoadingSkeleton />;
  if (isError || !data) return <SrsError onRetry={() => void refetch()} />;

  /* Session phase — full-screen, no padding */
  if (phase === 'session') {
    return <SrsSession />;
  }

  /* Entry and Summary share a centered column layout */
  return (
    <div className="flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[34rem]">
        {phase === 'entry' && (
          <SrsEntry
            wordsDue={data.wordsDue}
            exercises={data.exercises}
            reviewedToday={data.reviewedToday}
            dailyLimit={data.dailyLimit}
            onStart={(options) => startSession(options)}
          />
        )}

        {phase === 'summary' && <SessionSummary />}
      </div>
    </div>
  );
}
