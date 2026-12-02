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
 * What the BFF's `GET …/attempts/:attemptId/key` hands on from the engine's attempt record —
 * these five fields and nothing else (the record also holds the answer and the validator's
 * reading of it).
 */
export interface AttemptKeyResponse {
  status: AttemptStatus;
  templateCode: string;
  key: LearnerKey | null;
  selfRating: SelfRating | null;
  selfRatedAt: string | null;
}

export interface SelfRatingResponse {
  attemptId: string;
  rating: SelfRating;
  ratedAt: string;
}
