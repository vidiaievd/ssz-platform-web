'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useOnFreeOwnPlan } from '@/features/entitlements';

import { closePlusHint, takePlusHint } from '../plus-hint';
import { SELF_RATINGS, type SelfRating } from '../types';
import { sendSelfRating, useAttemptKey } from '../use-attempt-key';

import { LearnerKeyPanel } from './learner-key-panel';

export interface WorkOutcomeProps {
  exerciseId: string;
  /** The handed-in attempt — not necessarily the one the screen has open now. */
  attemptId: string;
  /**
   * What the solver knows of the attempt's state (its status or its `HandedIn`). A change reads
   * the key again: a model's verdict that lands while the screen waits opens it at once.
   */
  revision: string;
  /**
   * Off where the screen already showed the author's answers itself — `short_answer` closes its
   * questions one by one with the model answer under each.
   */
  showKey?: boolean;
}

/**
 * The end of a free-form exercise for the learner (platform plan 91, step 1a.4): the author's
 * answer under the work — after a verdict and, where nobody reviews the work (`NO_REVIEWER`),
 * with the three buttons of the learner's own rating, which go to spaced repetition.
 *
 * Draws nothing while the key is read or when the read fails: the solver's own card around it
 * already says where the work went.
 */
export function WorkOutcome({ exerciseId, attemptId, revision, showKey = true }: WorkOutcomeProps) {
  const state = useAttemptKey(exerciseId, attemptId, revision);
  const selfRated = state.status === 'NO_REVIEWER';

  if (state.loading && state.status === null) return null;
  if (state.failed && state.status === null) return null;

  const keyShown = showKey && state.key !== null;
  if (!keyShown && !selfRated) return null;

  return (
    <div className="mt-3 flex flex-col gap-3">
      {keyShown && state.key !== null && (
        <LearnerKeyPanel learnerKey={state.key} showRubric={selfRated} />
      )}
      {selfRated && (
        <SelfRatingCard
          exerciseId={exerciseId}
          attemptId={attemptId}
          rating={state.rating}
          hasKey={state.key !== null}
          onRated={state.setRating}
        />
      )}
      {selfRated && <PlusHint attemptId={attemptId} />}
    </div>
  );
}

function SelfRatingCard({
  exerciseId,
  attemptId,
  rating,
  hasKey,
  onRated,
}: {
  exerciseId: string;
  attemptId: string;
  rating: SelfRating | null;
  hasKey: boolean;
  onRated: (rating: SelfRating) => void;
}) {
  const t = useTranslations('ExerciseRunner.selfReview');
  const [busy, setBusy] = useState<SelfRating | null>(null);
  const [problem, setProblem] = useState<'closed' | 'failed' | null>(null);

  if (rating !== null) {
    return (
      <p className="text-[13px] text-(--ssz-text-secondary)" role="status">
        <span className="font-semibold text-(--ssz-text-primary)">
          {t('ratedAs', { rating: ratingLabel(t, rating) })}
        </span>{' '}
        {t('ratedWhy')}
      </p>
    );
  }

  async function rate(choice: SelfRating) {
    setBusy(choice);
    setProblem(null);
    const outcome = await sendSelfRating(exerciseId, attemptId, choice);
    setBusy(null);
    if (outcome.ok) onRated(outcome.rating);
    else setProblem(outcome.reason);
  }

  return (
    <div>
      <p className="text-[13.5px] font-semibold text-(--ssz-text-primary)">
        {hasKey ? t('askWithKey') : t('askWithoutKey')}
      </p>
      <p className="mt-0.5 text-[12.5px] text-(--ssz-text-secondary)">{t('askWhy')}</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('askWithKey')}>
        {SELF_RATINGS.map((choice) => (
          <button
            key={choice}
            type="button"
            disabled={busy !== null || problem === 'closed'}
            onClick={() => void rate(choice)}
            className="rounded-xl border-[1.5px] px-4 py-2 text-[13.5px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) disabled:opacity-60"
            style={{ borderColor: TONE[choice], color: TONE[choice] }}
          >
            {ratingLabel(t, choice)}
          </button>
        ))}
      </div>
      {problem !== null && (
        <p role="status" className="mt-1.5 text-[12.5px] text-(--ssz-feedback-no-fg)">
          {problem === 'closed' ? t('rateClosed') : t('rateFailed')}
        </p>
      )}
    </div>
  );
}

/** Spelled out per value: a template-literal key into this namespace sinks the type checker. */
function ratingLabel(
  t: ReturnType<typeof useTranslations<'ExerciseRunner.selfReview'>>,
  rating: SelfRating,
) {
  if (rating === 'GOOD') return t('ratingGood');
  if (rating === 'HARD') return t('ratingHard');
  return t('ratingAgain');
}

const TONE: Record<SelfRating, string> = {
  GOOD: 'var(--ssz-feedback-ok-fg)',
  HARD: 'var(--ssz-text-primary)',
  AGAIN: 'var(--ssz-feedback-no-fg)',
};

/**
 * One quiet line for a learner on the free plan (platform plan 91, phase 1a, point 7): no
 * modal, no lock, no banner — and not on every card (`plus-hint.ts` keeps the count).
 */
function PlusHint({ attemptId }: { attemptId: string }) {
  const t = useTranslations('ExerciseRunner.selfReview');
  const freePlan = useOnFreeOwnPlan();
  // Decided once, when the card mounts. It mounts only in the browser — after the key was read —
  // so there is no server render for the answer to disagree with.
  const [shown, setShown] = useState(
    () =>
      freePlan &&
      typeof window !== 'undefined' &&
      takePlusHint(
        attemptId,
        { session: window.sessionStorage, local: window.localStorage },
        Date.now(),
      ),
  );

  if (!shown) return null;
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-(--ssz-text-muted)">
      <span>{t('plusHint')}</span>
      <button
        type="button"
        aria-label={t('plusHintClose')}
        onClick={() => {
          closePlusHint(window.localStorage, Date.now());
          setShown(false);
        }}
        className="rounded p-0.5 hover:text-(--ssz-text-secondary) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus)"
      >
        <X aria-hidden className="h-3.5 w-3.5" />
      </button>
    </p>
  );
}
