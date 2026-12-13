import type { ProvisionalVerdict } from '@/features/student/exercises/types/attempts';

/**
 * "Мои работы" — what a learner handed in and what came back (plan 47, screen E).
 *
 * Everything here is either the learner's own doing or a person's word to them. What the
 * teacher's side holds — the answer key, the validator's breakdown, per-item notes not
 * released to the learner — has no shape in this file, because it never travels this way
 * (invariant 1).
 */

import type { AttemptStatus } from '@/features/student/exercises/types/attempts';

/**
 * `self` — free-form work nobody reviews (a learner without a school): the learner closes it
 * with their own rating beside the author's answer (platform plan 91, 1a.3c; plan 96, П-15).
 */
export type MySubmissionStatus = 'pending' | 'returned' | 'approved' | 'self';

/** The learner's own rating of a `self` row, as the engine stores it. */
export type MySubmissionSelfRating = 'GOOD' | 'HARD' | 'AGAIN';

/** Which slice of the list the screen is asking for. */
export type MySubmissionsFilter = 'all' | MySubmissionStatus;

/** The reviewer's word on one submission, as the learner may read it. */
export interface MySubmissionDecision {
  verdict: 'approved' | 'returned';
  /**
   * A teacher, or a model that read the work of a learner nobody reviews (plan 79, 2.3) —
   * which the row must say, and which has nobody to name.
   */
  by: 'teacher' | 'ai';
  /** `null` for a model's verdict. */
  teacherId: string | null;
  /** `null` when the directory could not name them — a verdict still stands unsigned. */
  teacherName: string | null;
  at: string;
  comment: string | null;
}

export interface MySubmission {
  id: string;
  exerciseId: string;
  /**
   * The template the work was done in, as the engine snapshotted it on the attempt.
   *
   * The card forks on it (47.3): an essay is written again in place, everything else is
   * handed back to the runner it was typed in. Kept as a plain string rather than a union
   * because a template this screen has never heard of must fall somewhere sensible rather
   * than fail to type-check a list.
   */
  exerciseType: string;
  /** The language the work was answered in — what a second attempt is started under. */
  targetLanguage: string;
  /** Course · lesson · exercise as they read when the work was started (44.4). */
  exerciseTitle: string | null;
  course: string | null;
  lesson: string | null;
  containerId: string | null;
  submittedAt: string;
  status: MySubmissionStatus;
  /** Which try this is, after a returned verdict. `1` for a first hand-in. */
  attemptNo: number;
  /**
   * When an answer is due, on `pending` rows that fall under a promise (invariant 2).
   *
   * `null` means nobody made one — neither the school nor the course set a response time —
   * and the screen says so rather than inventing a date the school never agreed to.
   */
  expectedResponseBy: string | null;
  decision: MySubmissionDecision | null;
  /**
   * Who reads this work (plan 79, 2.3c): a teacher, or — for a learner with no school — a
   * model. Known before the verdict, so a waiting row does not promise a teacher's queue.
   */
  reader: 'teacher' | 'ai';
  /**
   * A school that has a model read the work first (plan 80; OQ-110): on a `pending` row, its
   * verdict while the teacher's is awaited — it does not count yet. Null before it is in.
   */
  provisional: ProvisionalVerdict | null;
  /** The model reads this pending work before the teacher (OQ-110). */
  aiFirst: boolean;
  /** Whether "hand in again" would resume *this* row rather than a later one (47.1). */
  canResubmit: boolean;
  /** The learner's own rating of a `self` row; `null` — not rated yet, and on every other status. */
  selfRating: MySubmissionSelfRating | null;
  /**
   * A `self` row a model read in advisory mode (plan 91, 1.8-91): what it suggests beside the
   * learner's own rating — the review itself is on the exercise. Null when none was asked for.
   */
  advisory: MySubmissionAdvisory | null;
}

/** The compact form of a model's advisory review on a list row (plan 91, 1.8-91). */
export interface MySubmissionAdvisory {
  /** `pending` — AI is reading; `ready` — it suggests; `unavailable` — no review is coming. */
  status: 'pending' | 'ready' | 'unavailable';
  /** `ready` only. */
  suggestedRating: MySubmissionSelfRating | null;
}

/**
 * How much is waiting and how much came back.
 *
 * Only on an unfiltered list: a page of `status=returned` knows nothing about what is
 * pending, and a subtitle drawn from it would be counting the filter rather than the
 * learner's work. `partial` says the counts describe the loaded page and not the whole
 * list, the same way the teacher's queue reads "9+" rather than "9".
 */
export interface MySubmissionsSummary {
  pending: number;
  returned: number;
  partial: boolean;
}

export interface MySubmissionsResponse {
  summary: MySubmissionsSummary | null;
  items: MySubmission[];
  nextCursor: string | null;
}

/**
 * The verdict a second attempt is being made against, read back in the runner (47.3).
 *
 * Deliberately thinner than {@link MySubmission}: the banner over an exercise needs the
 * teacher's words and their name, and nothing that would put the learner's previous answer
 * — or anything derived from the key — on a screen they are about to answer on.
 */
export interface ReturnedVerdict {
  attemptId: string;
  exerciseId: string;
  /** The attempt's own state. Only `RETURNED` means "you are here to redo this". */
  status: AttemptStatus;
  comment: string | null;
  teacherName: string | null;
  at: string | null;
}
