import type { AiReviewMark, AiReviewRemark } from '@/features/student/ai-review/types';
import type { AttemptStatus } from '@/features/student/exercises/types/attempts';

/**
 * The author's answer a learner may read once their free-form work is closed — the engine's
 * `key` on the read of one attempt (platform plan 91, step 1a.3a; `learner-key.ts` there).
 *
 * Opens by the author's own settings: `afterGraded` on a verdict or on `NO_REVIEWER`,
 * `afterSubmit` / `onClose` as soon as the work is handed in, `never` — not at all. What travels
 * is what the author wrote for the learner; the teacher's notes stay on the server.
 */
export interface LearnerKeyCriterion {
  id: string;
  name: string;
  desc: string;
  weight: 1 | 2;
  /** Four level descriptors, weakest first. */
  levels: [string, string, string, string];
}

export interface WritingTaskKey {
  templateCode: 'writing_task';
  model: string | null;
  points: { id: string; text: string; required: boolean }[];
  rubric: LearnerKeyCriterion[] | null;
}

export interface ErrorCorrectionKey {
  templateCode: 'error_correction';
  items: {
    id: string;
    wrong: string;
    corrected: string;
    alternatives: string[];
    fixes: { wrong: string; fix: string; type: string; note: string }[];
  }[];
}

export interface TranslateKey {
  /** `translate_*` — one of the translate codes. */
  templateCode: string;
  items: {
    id: string;
    source: string;
    target: string;
    alternatives: string[];
    why: string | null;
  }[];
}

export interface ReadAloudKey {
  templateCode: 'read_aloud';
  mode: 'read' | 'monologue' | 'dialogue';
  prompts: { id: string; label: string; text?: string; model?: string }[];
  rubric: LearnerKeyCriterion[] | null;
}

export interface ShortAnswerKey {
  templateCode: 'short_answer';
  questions: { id: string; prompt: string; model: string; why: string }[];
}

export type LearnerKey =
  | WritingTaskKey
  | ErrorCorrectionKey
  | TranslateKey
  | ReadAloudKey
  | ShortAnswerKey;

/** The learner's own rating of work nobody reviews (plan 91, step 1a.3c). Memory reads 90 / 70 / 0. */
export type SelfRating = 'GOOD' | 'HARD' | 'AGAIN';

export const SELF_RATINGS: readonly SelfRating[] = ['GOOD', 'HARD', 'AGAIN'];

/**
 * A model's advisory review of work nobody reviews (plan 91, 1.8-91): a learner without a school
 * whose plan has `ai.review_advisory`. The work is closed as `NO_REVIEWER` at hand-in; the model
 * reads it afterwards and suggests one of the three ratings. The learner's own choice is what
 * reaches memory — the suggestion only highlights a button, and the learner may rate at any time.
 *
 * - `pending` — AI is reading (the engine stops saying so after 10 minutes);
 * - `ready` — the review and its suggestion;
 * - `unavailable` — no review is coming (failed, credits spent, too slow): rate alone.
 */
export type AdvisoryStatus = 'pending' | 'ready' | 'unavailable';

/** A remark of the review, with its place in the engine's list: that is how it is disputed. */
export interface AdvisoryRemark extends AiReviewRemark {
  index: number;
  /** «I said something else»: its rule is not brought back sooner (plan 104). */
  disputed: boolean;
}

export type SpeechTaskResult = 'yes' | 'partly' | 'no';

/** «Done / half done / not done» on a speech task, apart from the points (plan 104). */
export interface AdvisorySpeechMark {
  index: number;
  /** The prompt; null — the work as a whole. */
  itemKey: string | null;
  taskKey: string;
  result: SpeechTaskResult;
  reason: string;
  disputed: boolean;
}

export interface AdvisorySpeechWord {
  text: string;
  /** Both recognizers heard it. No remark is ever made on the others. */
  agreed: boolean;
}

export interface AdvisorySpeechPrompt {
  itemId: string;
  /** `unclear` — the speech could not be made out: no marks, and not a zero. */
  status: 'reviewed' | 'unclear';
  words: AdvisorySpeechWord[];
  marks: { criterionId: string; mark: 0 | 1 | 2 | 3 }[];
  points: number | null;
  max: number | null;
}

/** What only a live answer has — a `read_aloud` monologue or dialogue (plan 104). */
export interface AdvisorySpeech {
  points: number;
  max: number;
  criteria: { id: string; name: string; weight: 1 | 2; marked: boolean }[];
  prompts: AdvisorySpeechPrompt[];
}

export interface AdvisoryReview {
  status: AdvisoryStatus;
  /** `ready` only. AGAIN is highlighted like the others but never chosen for the learner. */
  suggestedRating: SelfRating | null;
  /** The model's summary, written to the learner; `ready` only. */
  comment: string | null;
  remarks: AdvisoryRemark[];
  /** A live answer only; null on a text work and unless `ready`. */
  speech: AdvisorySpeech | null;
  /** Speech tasks the model marked, on a live answer or a text work. */
  speechMarks: AdvisorySpeechMark[];
  /** `unavailable` because the month's reviews are spent: when they come back. */
  availableAt: string | null;
  /** An essay with a rubric: the model's mark per criterion, named and in rubric order. */
  marks: AiReviewMark[] | null;
}

/**
 * What the BFF's `GET …/attempts/:attemptId/key` hands on from the engine's attempt record —
 * these six fields and nothing else (the record also holds the answer and the validator's
 * reading of it).
 */
export interface AttemptKeyResponse {
  status: AttemptStatus;
  templateCode: string;
  key: LearnerKey | null;
  selfRating: SelfRating | null;
  selfRatedAt: string | null;
  /** Null when no advisory review was asked for (plan 91, 1.8-91). */
  advisory: AdvisoryReview | null;
}

export interface SelfRatingResponse {
  attemptId: string;
  rating: SelfRating;
  ratedAt: string;
}
