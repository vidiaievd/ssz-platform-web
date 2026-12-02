'use client';

import { useEffect, useRef } from 'react';
import { CheckCircle2, BarChart2, ChevronRight, PenLine } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Link } from '@/lib/i18n/navigation';

import type { SrsDueExercise } from '../../types';

/* ── Caught-up (0 due) ─────────────────────────────────────────────── */

function CaughtUpState() {
  const t = useTranslations('Srs');

  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <CheckCircle2 className="h-14 w-14 text-[var(--ssz-color-success-500)]" aria-hidden />
      <div className="space-y-1">
        <h1 className="text-[30px] font-bold text-[var(--ssz-text-primary)]">
          {t('entry.caughtUp.title')}
        </h1>
        <p className="text-[var(--ssz-text-secondary)]">{t('entry.caughtUp.subtitle')}</p>
      </div>
      <div className="flex flex-col gap-2 w-full">
        <Button asChild>
          <Link href="/student/enrolled/vocabulary">{t('entry.caughtUp.studyNew')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/student/srs/stats">
            <BarChart2 className="mr-2 h-4 w-4" aria-hidden />
            {t('entry.stats')}
          </Link>
        </Button>
      </div>
    </div>
  );
}

/* ── Due hero ──────────────────────────────────────────────────────── */

interface SrsEntryProps {
  /** Word cards the session can show — the session is only theirs. */
  wordsDue: number;
  /**
   * Exercises to repeat (plan 96, П-17): they open on their own page, not in the session, so
   * they are listed beside it rather than counted into it (1.8-29, 1.8-33).
   */
  exercises: SrsDueExercise[];
  reviewedToday: number;
  dailyLimit: number;
  /**
   * `carryOnPastLimit` is set only when the learner picked "keep going" from the
   * quota-met state, and travels with every review of that session.
   */
  onStart: (options?: { carryOnPastLimit: boolean }) => void;
}

export function SrsEntry({
  wordsDue,
  exercises,
  reviewedToday,
  dailyLimit,
  onStart,
}: SrsEntryProps) {
  const t = useTranslations('Srs');

  if (wordsDue === 0 && exercises.length === 0) {
    return <CaughtUpState />;
  }

  return (
    <div className="flex flex-col gap-10">
      {/* No words due: no session to start — an empty one was a white screen (1.8-33). */}
      {wordsDue > 0 ? (
        <WordsDue
          wordsDue={wordsDue}
          limitReached={reviewedToday >= dailyLimit}
          onStart={onStart}
        />
      ) : (
        <p className="text-center text-sm text-[var(--ssz-text-secondary)]">{t('entry.noWords')}</p>
      )}

      {exercises.length > 0 && <ExercisesDue exercises={exercises} />}

      <Button asChild variant="ghost" className="w-full">
        <Link href="/student/srs/stats">
          <BarChart2 className="mr-2 h-4 w-4" aria-hidden />
          {t('entry.stats')}
        </Link>
      </Button>
    </div>
  );
}

/* ── Words: the review session ─────────────────────────────────────── */

function WordsDue({
  wordsDue: dueCount,
  limitReached,
  onStart,
}: {
  wordsDue: number;
  limitReached: boolean;
  onStart: SrsEntryProps['onStart'];
}) {
  const t = useTranslations('Srs');

  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div className="space-y-1">
        <p
          className="text-[clamp(40px,9vw,56px)] font-bold tracking-[var(--ssz-tracking-tight)] text-[var(--ssz-text-primary)]"
          aria-label={t('entry.dueToday', { count: dueCount })}
        >
          {dueCount}
        </p>
        <p className="text-[var(--ssz-text-secondary)]">
          {t('entry.dueToday', { count: dueCount })}
        </p>
      </div>

      {limitReached && (
        <p className="rounded-[var(--ssz-radius-lg)] bg-[var(--ssz-bg-subtle)] border border-[var(--ssz-border-default)] px-4 py-2 text-sm text-[var(--ssz-text-secondary)]">
          {t('entry.quotaMet.body')}
        </p>
      )}

      {/*
        Past the quota the screen stops refusing and starts offering. The material is
        already due: not doing it today only moves it to tomorrow, and the one real
        cost — tiredness — can only be judged by the person feeling it.

        Finishing is the primary action, carrying on the secondary one. That order is
        the whole recommendation; there is deliberately no streak, no over-quota
        counter and no praise for going on, because in spaced repetition the extra
        work is paid for later.
      */}
      <div className="flex flex-col gap-2 w-full">
        {limitReached ? (
          <>
            <Button asChild autoFocus className="w-full">
              <Link href="/student/enrolled">{t('entry.quotaMet.finish')}</Link>
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => onStart({ carryOnPastLimit: true })}
            >
              {t('entry.quotaMet.carryOn')}
            </Button>
          </>
        ) : (
          <Button onClick={() => onStart()} autoFocus className="w-full">
            {t('entry.start')}
          </Button>
        )}
      </div>
    </div>
  );
}

/* ── Exercises: each opens on its own page ─────────────────────────── */

function ExercisesDue({ exercises }: { exercises: SrsDueExercise[] }) {
  const t = useTranslations('Srs');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const ref = useRef<HTMLElement>(null);

  // «Exercises» on the Training page lands here (`#exercises`); the list renders only after the
  // queue is read, too late for the browser's own jump to the anchor.
  useEffect(() => {
    if (window.location.hash === '#exercises') ref.current?.scrollIntoView({ block: 'start' });
  }, []);

  return (
    <section
      ref={ref}
      aria-labelledby="srs-exercises-due"
      className="flex flex-col gap-3"
      id="exercises"
    >
      <div>
        <h2
          id="srs-exercises-due"
          className="text-base font-semibold text-[var(--ssz-text-primary)]"
        >
          {t('entry.exercises.title', { count: exercises.length })}
        </h2>
        <p className="mt-0.5 text-[13px] text-[var(--ssz-text-secondary)]">
          {t('entry.exercises.hint')}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {exercises.map((exercise) => (
          <li key={exercise.exerciseId}>
            <Link
              href={`/student/exercises/${exercise.exerciseId}`}
              className="flex items-center gap-3 rounded-[var(--ssz-radius-md)] border-[1.5px] border-[var(--ssz-border-default)] bg-[var(--ssz-bg-surface)] px-3.5 py-3 text-left hover:bg-[var(--ssz-bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ssz-border-focus)]"
            >
              <PenLine className="h-4 w-4 shrink-0 text-[var(--ssz-text-muted)]" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-[var(--ssz-text-primary)]">
                  {exercise.title ?? t('entry.exercises.untitled')}
                </span>
                <span className="block text-xs text-[var(--ssz-text-muted)]">
                  {t('entry.exercises.due', {
                    when: format.relativeTime(new Date(exercise.dueAt), now),
                  })}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ssz-text-muted)]" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
