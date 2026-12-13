/**
 * «Check» before hand-in — the rehearsal with a model (platform plan 84, web step 8).
 *
 * exercise-engine `POST /exercises/:exerciseId/attempts/:attemptId/check`; the contract is plan
 * 84 «Ход работ», row 5. A rehearsal changes nothing: the attempt stays in progress, no event
 * goes out, no card is rated and no progress moves — only the hand-in does that.
 */

export type FeedbackKind =
  | 'grammar'
  | 'lexis'
  | 'spelling'
  | 'pronunciation'
  | 'fluency'
  | 'content';

/**
 * The rule a remark is about (platform plan 85, step 8) — only one the learner has reached in
 * the course. `in_queue`: the learner has a card, and the server has already pulled it closer;
 * `covered`: reached, no card.
 */
export interface FeedbackAtom {
  atomId: string;
  status: 'in_queue' | 'covered';
  ruleTitle: string;
  title: string;
}

export interface FeedbackItem {
  kind: FeedbackKind;
  original: string | null;
  suggestion: string | null;
  explanation: string;
  severity: 'minor' | 'major';
  atom: FeedbackAtom | null;
  /** The sound a pronunciation remark is about (`nb:uu`) — its card says how it is made. */
  soundAtomId: string | null;
}

/** One sound of a heard word (platform plan 95, step 3): its time is on the recording's clock. */
export interface FeedbackPhoneme {
  /** IPA; empty where the word's readings differ in it — timed and scored, not named. */
  symbol: string;
  accuracy: number | null;
  startMs: number | null;
  durationMs: number | null;
  /** The syllable of the word the sound is in, 0-based; absent from an older answer (plan 91, Ф4). */
  syllable?: number | null;
  /** The sound's card (`nb:kj`) when the server named the sound. */
  atomRef?: string | null;
}

export interface FeedbackWord {
  text: string;
  passageIndex: number | null;
  /** 0–100; null when the provider gave no pronunciation scores. */
  accuracy: number | null;
  /** Where the word is in the recording, ms — the trainer cuts the learner's wave to it. */
  startMs?: number;
  endMs?: number;
  /** Absent when the word's sounds were not aligned (plan 88): no marks, the word scored whole. */
  phonemes?: FeedbackPhoneme[];
}

/** The model's reading of the work (platform `AiFeedback`, minus what the web does not draw). */
export interface Feedback {
  summary: string;
  items: FeedbackItem[];
  words: FeedbackWord[];
}

/** What the school's limits leave. `null` — no limit, or not read. */
export interface PrecheckRemaining {
  exercise: number | null;
  learnerChecksApprox: number | null;
}

export type PrecheckAi =
  | { status: 'ok' }
  /**
   * `exercise_limit`, `learner_limit`, `pool_empty`, `unaskable`, `not_available`, … `periodEnd`
   * (ISO) on `pool_empty` when the server knew it: when the payer's credits renew (plan 96, step 5).
   * `detail` — what an `unaskable` lacked: `empty_answer`, or `ai_off` / `no_checks` /
   * `machine_cannot_check`, the author left a model nothing to read (plan 91, 1.8-62).
   */
  | { status: 'refused'; reason: string; detail?: string; periodEnd?: string }
  | { status: 'failed'; errorCode: string }
  /** `key_settles`, or why this school's learner cannot ask a model. */
  | { status: 'not_asked'; reason: string };

export interface ReadingPrompt {
  itemId: string;
  percent: number;
  passed: boolean;
}

export interface PrecheckResult {
  /** The course of the attempt; what «add the rule to review» is asked with. */
  courseId: string | null;
  /** The free, key-based half (`error_correction`, `translate_*`); the template reads it. */
  selfCheck: unknown | null;
  ai: PrecheckAi;
  feedback: Feedback | null;
  /** `read_aloud`: how much of each passage the speech model heard read. */
  reading: { passPercent: number; prompts: ReadingPrompt[] } | null;
  remaining: PrecheckRemaining | null;
}
