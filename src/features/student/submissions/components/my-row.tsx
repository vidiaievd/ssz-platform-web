'use client';

import { useId } from 'react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { Check, ChevronRight, Clock, Undo2, UserCheck } from 'lucide-react';

import { Link } from '@/lib/i18n/navigation';

import { AiReviewPanel, ProvisionalVerdictCard } from '@/features/student/ai-review';
import { cn } from '@/lib/utils';

import { resubmitModeFor, runnerHref } from '../lib/resubmit-route';
import type { MySubmission, MySubmissionSelfRating, MySubmissionStatus } from '../types';

import { ResubmitPanel } from './resubmit-panel';

/**
 * The states a learner's submission can be in, and the colour each carries.
 *
 * Blue for waiting, amber for back, green for done — the same three the teacher's side
 * uses, so that one subsystem does not change its mind about what amber means halfway
 * between two screens (COMPONENTS §E). Violet for work the learner closes themselves
 * (plan 96, П-15): no reviewer's colour, since nobody reviewed it.
 */
const STATUS_TONE: Record<MySubmissionStatus, string> = {
  pending: 'oklch(0.60 0.12 235)',
  returned: 'oklch(0.62 0.11 82)',
  approved: 'oklch(0.55 0.12 145)',
  self: 'oklch(0.56 0.12 300)',
};

const STATUS_ICON = { pending: Clock, returned: Undo2, approved: Check, self: UserCheck } as const;

const MINUTE_MS = 60_000;

export interface MyRowProps {
  submission: MySubmission;
  open: boolean;
  onToggle: () => void;
  /**
   * Off inside a lesson group, where the heading above already carries the course and the
   * lesson — repeating them on every row is the twelve-identical-lines list §E asks to
   * stop making.
   */
  showPath?: boolean;
}

/**
 * One submission, and everything the learner is owed about it.
 *
 * Collapsed it answers "was it looked at"; open it answers "what did they say". A returned
 * one opens itself, because a comment that must be found is a comment that goes unread —
 * the whole point of putting the teacher's words here rather than only in a notification
 * (criterion 39).
 *
 * The tinting is `color-mix` over the surface rather than the flat amber of the mockup:
 * the design names one value for a light page, and this component renders on a dark one
 * too, where a fixed near-white would be a hole cut in the screen.
 */
export function MyRow({ submission, open, onToggle, showPath = true }: MyRowProps) {
  const t = useTranslations('Review.student');
  const tRating = useTranslations('ExerciseRunner.selfReview');
  const format = useFormatter();

  const tone = STATUS_TONE[submission.status];
  const Icon = STATUS_ICON[submission.status];
  const returned = submission.status === 'returned';
  const bodyId = useId();

  const teacher = submission.decision?.teacherName ?? null;
  /** Closed on the learner's own rating (plan 96, П-15): no reviewer, no verdict, no due date. */
  const self = submission.status === 'self';
  const selfRating =
    self && submission.selfRating !== null ? ratingLabel(tRating, submission.selfRating) : null;
  /** A model's advisory review of this `self` row (plan 91, 1.8-91): reading, or its suggestion. */
  const advisory = self ? submission.advisory : null;
  const aiReading = advisory?.status === 'pending';
  const suggested =
    advisory?.status === 'ready' && advisory.suggestedRating !== null
      ? ratingLabel(tRating, advisory.suggestedRating)
      : null;
  /** A model's verdict (plan 79, 2.3c): labelled as such on the row and in full when open. */
  const byAi = submission.reader === 'ai' && !self;
  const decidedAt = submission.decision
    ? format.relativeTime(new Date(submission.decision.at))
    : null;
  // «Здано 2 години тому», never «щойно тому» / «1 година тому»: the whole phrase comes from
  // the locale's own relative time, which knows its cases. Floored at a minute so a fresh
  // hand-in does not read «handed in now».
  const now = useNow({ updateInterval: MINUTE_MS }).getTime();
  const handedIn = format.relativeTime(
    new Date(Math.min(new Date(submission.submittedAt).getTime(), now - MINUTE_MS)),
  );
  const dueAt =
    submission.expectedResponseBy === null ? null : new Date(submission.expectedResponseBy);

  return (
    <div
      className="overflow-hidden rounded-[13px] border-[1.5px]"
      style={{
        borderColor: returned
          ? `color-mix(in oklch, ${tone} 45%, var(--ssz-border-default))`
          : 'var(--ssz-border-default)',
        background: returned
          ? `color-mix(in oklch, ${tone} 7%, var(--ssz-bg-surface))`
          : 'var(--ssz-bg-surface)',
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span
          aria-hidden
          className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
          style={{ background: `color-mix(in oklch, ${tone} 12%, transparent)`, color: tone }}
        >
          <Icon size={17} />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {submission.exerciseTitle ?? t('row.attempt', { n: submission.attemptNo })}
          </span>
          {showPath && (submission.course !== null || submission.lesson !== null) && (
            <span className="mt-px block truncate text-xs text-(--ssz-text-secondary)">
              {[submission.course, submission.lesson].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>

        <span className="shrink-0 text-right">
          {/*
            The state in words beside the colour, never instead of it — the same rule the
            teacher's queue holds itself to, and the one thing a reader who does not see
            the tint has to go on.
          */}
          <span className="block text-[12.5px] font-semibold" style={{ color: tone }}>
            {t(`status.${submission.status}`)}
          </span>
          <span className="mt-px block text-[11.5px] text-(--ssz-text-muted)">
            {self
              ? selfRating !== null
                ? suggested !== null
                  ? `${selfRating} · ${t('self.aiSaid', { rating: suggested })}`
                  : selfRating
                : suggested !== null
                  ? t('self.suggested', { rating: suggested })
                  : aiReading
                    ? t('self.aiReading')
                    : t('self.unrated')
              : submission.status === 'pending'
                ? byAi
                  ? t('due.ai')
                  : dueAt === null
                    ? t('due.unknown')
                    : t(dueAt.getTime() < now ? 'due.overdue' : 'due.expected', {
                        when: format.relativeTime(dueAt),
                      })
                : byAi
                  ? t('row.ai', { when: decidedAt ?? '' })
                  : teacher === null
                    ? t('row.unsigned', { when: decidedAt ?? '' })
                    : t('row.signed', { teacher, when: decidedAt ?? '' })}
          </span>
        </span>

        <ChevronRight
          aria-hidden
          size={16}
          className={cn(
            'shrink-0 text-(--ssz-text-muted) motion-safe:transition-transform',
            open && 'rotate-90',
          )}
        />
      </button>

      {open && (
        <div id={bodyId} className="flex flex-col gap-3 pb-4 pl-[63px] pr-4">
          {/*
            Nobody reviews this work: the learner rates it on the exercise, beside the author's
            answer — the row only says whether that is done and leads there.
          */}
          {self && (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] leading-relaxed text-(--ssz-text-secondary)">
                {selfRating !== null
                  ? t('self.bodyRated', { when: handedIn, rating: selfRating })
                  : suggested !== null
                    ? t('self.bodySuggested', { when: handedIn, rating: suggested })
                    : aiReading
                      ? t('self.bodyAiReading', { when: handedIn })
                      : t('self.bodyUnrated', { when: handedIn })}
              </p>
              <Link
                href={`/student/exercises/${submission.exerciseId}`}
                className={cn(
                  'inline-flex items-center self-start rounded-[10px] px-4 py-2 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus)',
                  selfRating === null
                    ? 'bg-(--ssz-color-primary-500) text-white hover:bg-(--ssz-color-primary-600)'
                    : 'border-[1.5px] border-(--ssz-border-default) text-(--ssz-text-primary) hover:bg-(--ssz-bg-subtle)',
                )}
              >
                {selfRating !== null
                  ? t('self.open')
                  : suggested !== null
                    ? t('self.confirm')
                    : t('self.rate')}
              </Link>
            </div>
          )}
          {submission.status === 'pending' && byAi && (
            <p className="text-[13px] leading-relaxed text-(--ssz-text-secondary)">
              {t('pending.ai', { when: handedIn })}
            </p>
          )}
          {submission.status === 'pending' && !byAi && (
            <div className="text-[13px] leading-relaxed text-(--ssz-text-secondary)">
              <p>{t('pending.body', { when: handedIn })}</p>
              {/*
                Invariant 2: waiting without a date reads as lost. And where a date exists,
                it is said to be the usual time rather than a countdown — a school that
                answers in a day and a half has not broken a promise at hour 25.
              */}
              <p className="mt-1.5 text-(--ssz-text-muted)">{t('due.note')}</p>
            </div>
          )}

          {/*
            A school that has a model read the work first (plan 80; OQ-110): its verdict, marked
            as not counting yet, while the teacher's is awaited — or that it is still coming.
          */}
          {submission.status === 'pending' && !byAi && submission.provisional !== null && (
            <ProvisionalVerdictCard
              exerciseId={submission.exerciseId}
              attemptId={submission.id}
              templateCode={submission.exerciseType}
              verdict={submission.provisional}
            />
          )}
          {submission.status === 'pending' &&
            !byAi &&
            submission.provisional === null &&
            submission.aiFirst && (
              <p className="text-[13px] leading-relaxed text-(--ssz-text-secondary)">
                {t('pending.aiFirst')}
              </p>
            )}

          {/*
            A model's verdict is shown whole, under its label, with the learner's way to say
            it is wrong — its summary is the comment, so the teacher's comment card below
            would only repeat it under the wrong heading.
          */}
          {byAi && submission.decision !== null && (
            <AiReviewPanel
              exerciseId={submission.exerciseId}
              attemptId={submission.id}
              templateCode={submission.exerciseType}
            />
          )}

          {!byAi && submission.decision?.comment != null && submission.decision.comment !== '' && (
            <div className="rounded-[11px] border-[1.5px] border-(--ssz-border-default) bg-(--ssz-bg-surface) px-3.5 py-3">
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-(--ssz-text-muted)">
                {teacher === null ? t('comment.unsigned') : t('comment.label', { teacher })}
              </div>
              <p
                className="text-[14.5px] leading-relaxed"
                style={{ fontFamily: 'var(--ssz-font-reading)' }}
              >
                {submission.decision.comment}
              </p>
            </div>
          )}

          {/*
            Criterion 40: a pass with nothing written on it is still something a person
            decided, and an empty card would read as "nobody got to it yet" — which is the
            exact confusion this whole screen exists to end.
          */}
          {!byAi && submission.status === 'approved' && !submission.decision?.comment && (
            <p className="text-[13px] text-(--ssz-text-secondary)">{t('approved.noComment')}</p>
          )}

          {/*
            The way back into the work, beside the words that sent it back (criterion 39).

            Which way that is depends on the exercise, not on the layout: an essay is one
            block of text and is rewritten right here, under the comment; anything with
            items, a self-check or a keyboard pad of its own belongs in the runner it was
            typed in, and goes there with the comment carried above the task.

            `canResubmit` is the engine's answer to "would another go resume *this* row" —
            an older returned attempt that a later one already superseded gets the note
            instead of the button, because the button would quietly resume the newer one.
          */}
          {returned &&
            (submission.canResubmit ? (
              resubmitModeFor(submission.exerciseType) === 'in-place' ? (
                <ResubmitPanel submission={submission} />
              ) : (
                <div className="flex flex-col gap-1.5">
                  <Link
                    href={runnerHref(submission)}
                    className="inline-flex items-center self-start rounded-[10px] bg-(--ssz-color-primary-500) px-4 py-2 text-[13px] font-bold text-white transition-colors hover:bg-(--ssz-color-primary-600) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus)"
                  >
                    {t('redo.again')}
                  </Link>
                  <p className="text-[12.5px] text-(--ssz-text-secondary)">{t('returned.hint')}</p>
                </div>
              )
            ) : (
              <p className="text-[12.5px] text-(--ssz-text-secondary)">
                {t('returned.superseded')}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}

/** Spelled out per value: a template-literal key into this namespace sinks the type checker. */
function ratingLabel(
  t: ReturnType<typeof useTranslations<'ExerciseRunner.selfReview'>>,
  rating: MySubmissionSelfRating,
): string {
  if (rating === 'GOOD') return t('ratingGood');
  if (rating === 'HARD') return t('ratingHard');
  return t('ratingAgain');
}
