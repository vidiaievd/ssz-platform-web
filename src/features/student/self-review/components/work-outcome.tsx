'use client';

import { useEffect, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';

import { AiReviewBody } from '@/features/student/ai-review/components/ai-review-panel';
import { useOnFreeOwnPlan } from '@/features/entitlements';

import { closePlusHint, takePlusHint } from '../plus-hint';
import { SELF_RATINGS, type AdvisoryRemark, type AdvisoryReview, type SelfRating } from '../types';
import { sendSelfRating, useAttemptKey } from '../use-attempt-key';
import { useDispute, type Dispute } from '../use-dispute';
import { useSpeechTaskNames } from '../use-speech-task-names';

import { DisputeProblem, RemarkDispute, SpeechMarkBox } from './advisory-rows';
import { LearnerKeyPanel } from './learner-key-panel';
import {
  SpeechNotMadeOut,
  SpeechReviewCards,
  anyReviewed,
  type SpeechScreen,
} from './speech-review';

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
  /**
   * A monologue or a dialogue (plan 104): what the screen knows of its prompts, so the review
   * is drawn prompt by prompt. Absent for every text work and for a passage read aloud.
   */
  speech?: SpeechScreen;
}

/**
 * The end of a free-form exercise for the learner (platform plan 91, step 1a.4): the author's
 * answer under the work — after a verdict and, where nobody reviews the work (`NO_REVIEWER`),
 * with the three buttons of the learner's own rating, which go to spaced repetition.
 *
 * Draws nothing while the key is read or when the read fails: the solver's own card around it
 * already says where the work went.
 *
 * A learner whose plan has `ai.review_advisory` (plan 91, 1.8-91) gets a model's review of the
 * same work above it: «AI is reading…», then the remarks and the rating the model suggests,
 * highlighted among the three buttons. The choice stays the learner's — nothing is preselected,
 * and the buttons work while the model is still reading or when its review never comes.
 */
export function WorkOutcome({
  exerciseId,
  attemptId,
  revision,
  showKey = true,
  speech,
}: WorkOutcomeProps) {
  const state = useAttemptKey(exerciseId, attemptId, revision);
  const selfRated = state.status === 'NO_REVIEWER';
  const locale = useLocale();
  const dispute = useDispute(exerciseId, attemptId, state.setAdvisory);
  const review = selfRated ? state.advisory : null;
  const names = useSpeechTaskNames(
    review !== null && review.speechMarks.length > 0 ? (speech?.language ?? 'nb') : null,
    locale,
  );
  const spoken = speech !== undefined && review?.status === 'ready' ? review.speech : null;
  const cards = anyReviewed(spoken);

  const onTakesShown = speech?.onTakesShown;
  useEffect(() => {
    onTakesShown?.(cards);
  }, [cards, onTakesShown]);

  if (state.loading && state.status === null) return null;
  if (state.failed && state.status === null) return null;

  const keyShown = showKey && state.key !== null;
  if (!keyShown && !selfRated) return null;
  const advisory = review;
  const rated = state.rating !== null;
  const suggested = advisory?.status === 'ready' ? advisory.suggestedRating : null;

  return (
    <div className="mt-3 flex flex-col gap-3">
      {advisory !== null &&
        (speech !== undefined && spoken !== null && cards ? (
          <SpeechReviewCards
            advisory={advisory}
            speech={spoken}
            screen={speech}
            examples={state.key !== null && 'prompts' in state.key ? state.key.prompts : []}
            names={names}
            rated={rated}
            dispute={dispute}
          />
        ) : spoken !== null ? (
          <SpeechNotMadeOut onRedo={speech?.onRedo} />
        ) : (
          <AdvisoryPanel
            advisory={advisory}
            templateCode={state.templateCode ?? ''}
            spoken={speech !== undefined}
            names={names}
            rated={rated}
            dispute={dispute}
          />
        ))}
      {/* The cards carry each prompt's example themselves. */}
      {keyShown && !cards && state.key !== null && (
        <LearnerKeyPanel learnerKey={state.key} showRubric={selfRated} />
      )}
      {selfRated && (
        <SelfRatingCard
          exerciseId={exerciseId}
          attemptId={attemptId}
          rating={state.rating}
          hasKey={keyShown}
          suggested={suggested}
          bringsRules={advisory?.remarks.some((r) => !r.disputed) === true}
          onRated={state.setRating}
        />
      )}
      {selfRated && advisory === null && <PlusHint attemptId={attemptId} />}
    </div>
  );
}

function SelfRatingCard({
  exerciseId,
  attemptId,
  rating,
  hasKey,
  suggested,
  bringsRules,
  onRated,
}: {
  exerciseId: string;
  attemptId: string;
  rating: SelfRating | null;
  hasKey: boolean;
  /** The rating a model's ready advisory review suggests; highlighted, never chosen for them. */
  suggested: SelfRating | null;
  /** The review has remarks whose rules the rating will bring back sooner (plan 104). */
  bringsRules: boolean;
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
        {suggested !== null && suggested !== rating && (
          <> {t('advisory.ratedOther', { rating: ratingLabel(t, suggested) })}</>
        )}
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
        {suggested !== null ? t('advisory.ask') : hasKey ? t('askWithKey') : t('askWithoutKey')}
      </p>
      <p className="mt-0.5 text-[12.5px] text-(--ssz-text-secondary)">
        {suggested !== null
          ? t('advisory.askWhy', { rating: ratingLabel(t, suggested) })
          : t('askWhy')}
        {bringsRules && <> {t('speech.rulesSooner')}</>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('askWithKey')}>
        {SELF_RATINGS.map((choice) => {
          const highlighted = choice === suggested;
          return (
            <button
              key={choice}
              type="button"
              disabled={busy !== null || problem === 'closed'}
              onClick={() => void rate(choice)}
              data-suggested={highlighted || undefined}
              className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] px-4 py-2 text-[13.5px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) disabled:opacity-60"
              style={
                highlighted
                  ? {
                      borderColor: TONE[choice],
                      color: TONE[choice],
                      background: `color-mix(in oklch, ${TONE[choice]} 14%, transparent)`,
                      boxShadow: `0 0 0 1.5px ${TONE[choice]}`,
                    }
                  : { borderColor: TONE[choice], color: TONE[choice] }
              }
            >
              {highlighted && <Sparkles aria-hidden className="h-3.5 w-3.5 shrink-0" />}
              {ratingLabel(t, choice)}
              {highlighted && <span className="sr-only"> — {t('advisory.suggested')}</span>}
            </button>
          );
        })}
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

/**
 * The model's advisory review (plan 91, 1.8-91), labelled as AI's from the first frame: reading,
 * the review, or one line that it is not coming. No dispute — the learner's rating is the answer.
 */
function AdvisoryPanel({
  advisory,
  templateCode,
  spoken,
  names,
  rated,
  dispute,
}: {
  advisory: AdvisoryReview;
  templateCode: string;
  /** A live answer: the machine listens rather than reads. */
  spoken: boolean;
  names: ReadonlyMap<string, string>;
  rated: boolean;
  dispute: Dispute;
}) {
  const t = useTranslations('ExerciseRunner.selfReview.advisory');
  const ts = useTranslations('ExerciseRunner.selfReview.speech');
  const format = useFormatter();

  if (advisory.status === 'unavailable' && advisory.availableAt !== null) {
    return (
      <section className="flex flex-col gap-1.5 rounded-[11px] border-[1.5px] border-(--ssz-border-default) bg-(--ssz-bg-surface) px-3.5 py-3">
        <h3 className="text-[15px] font-bold">{ts('spentTitle')}</h3>
        <p role="status" className="text-[13px] leading-relaxed">
          {ts('spentBody', {
            date: format.dateTime(new Date(advisory.availableAt), {
              day: 'numeric',
              month: 'long',
            }),
          })}
        </p>
      </section>
    );
  }

  if (advisory.status === 'unavailable') {
    return (
      <p role="status" className="text-[12.5px] text-(--ssz-text-secondary)">
        {t('unavailable')}
      </p>
    );
  }

  return (
    <section
      aria-label={t('label')}
      className="flex flex-col gap-3 rounded-[11px] border-[1.5px] border-dashed border-(--ssz-border-strong) bg-(--ssz-bg-surface) px-3.5 py-3"
    >
      <header>
        <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.07em] text-(--ssz-text-accent)">
          <Sparkles aria-hidden className="h-3.5 w-3.5 shrink-0" />
          {t('label')}
        </p>
        {advisory.status === 'ready' && (
          <p className="mt-1 text-[12.5px] text-(--ssz-text-secondary)">{t('caveat')}</p>
        )}
      </header>

      {advisory.status === 'pending' ? (
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-[13px] text-(--ssz-text-secondary)"
        >
          <Loader2 aria-hidden className="h-4 w-4 shrink-0 motion-safe:animate-spin" />
          {spoken ? ts('listening') : t('reading')}
        </p>
      ) : (
        <>
          {advisory.comment !== null && (
            <p
              className="text-[14.5px] leading-relaxed"
              style={{ fontFamily: 'var(--ssz-font-reading)' }}
            >
              {advisory.comment}
            </p>
          )}
          {advisory.speechMarks.map((mark) => (
            <SpeechMarkBox
              key={mark.index}
              mark={mark}
              name={names.get(mark.taskKey) ?? null}
              dispute={dispute}
            />
          ))}
          <AiReviewBody
            items={advisory.remarks}
            marks={advisory.marks}
            templateCode={templateCode}
            // The body hands back the very rows it was given.
            remarkFooter={(remark) => (
              <RemarkDispute
                remark={remark as AdvisoryRemark}
                rated={rated}
                spoken={false}
                dispute={dispute}
              />
            )}
          />
          <DisputeProblem dispute={dispute} />
        </>
      )}
    </section>
  );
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
