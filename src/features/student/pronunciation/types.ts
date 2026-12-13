import type { Feedback } from '@/features/student/precheck';

/** What the learner is to say now (platform `StepView`, plan 86 step 13.4). */
export type SessionStep =
  | {
      phase: 'diagnostic';
      atomId: string;
      family: string;
      index: number;
      total: number;
      word: string;
      sentence: string;
      /** Said in the carrier frame (the toneme) or alone (every other sound) — plan 91, Ф5 / F1. */
      framed: boolean;
    }
  | {
      phase: 'drill';
      atomId: string;
      family: string;
      elementIndex: number;
      element:
        | { kind: 'word'; word: string }
        | { kind: 'pair'; words: [string, string]; judged: number[] }
        | { kind: 'phrase'; text: string };
      /** The word of this take; null for a phrase. */
      say: string | null;
      sentence: string;
      /** The word in the carrier frame (the toneme); false — the word alone or a course line. */
      framed: boolean;
      fails: number;
    };

/** `skipped` — its words could not be measured and nothing on it passed (plan 91, 1.8-123). */
export type SoundStatus = 'pending' | 'open' | 'passed' | 'failed' | 'skipped';

export type DoneReason = 'finished' | 'take_limit' | 'stopped' | 'pool_empty' | 'not_available';

export interface SoundSession {
  attemptId: string;
  resumed: boolean;
  /** When the engine closes the session unfinished (ISO); null when it did not say. */
  expiresAt: string | null;
  language: string;
  basis: 'chosen' | 'record' | 'diagnostic';
  phase: 'diagnostic' | 'drill' | 'done';
  doneReason: DoneReason | null;
  takes: number;
  maxTakes: number;
  /** Sent back with a take; another one answers 409. */
  takeIndex: number;
  sounds: Array<{ atomId: string; family: string; status: SoundStatus }>;
  diagnostic: { measured: number; total: number } | null;
  step: SessionStep | null;
}

/** What one session may cost; warn only when the learner pays and the rest is under the estimate. */
export interface SessionBudget {
  payer: 'school' | 'learner';
  metered: boolean;
  remainingCredits: number | null;
  estimatedCredits: number | null;
}

export interface ReferenceClip {
  word: string;
  url: string;
  mimeType: string;
}

/** The base's words about a sound, in the interface language. */
export interface SoundInstruction {
  atomId: string;
  title: string;
  howTo: string;
  drill: string | null;
  commonError: string | null;
  ukNote: string | null;
}

export interface SessionItems {
  session: SoundSession;
  clips: ReferenceClip[];
  instruction: SoundInstruction | null;
}

export type StepEvent =
  | { kind: 'retry' | 'side_passed' | 'element_passed' | 'sound_failed' | 'sound_passed'; atomId: string }
  | { kind: 'diagnostic_measured'; atomId: string; weak: boolean }
  /**
   * The session left the word and went on: it measured nothing twice in a row (plan 91, 1.8-123), or
   * it cannot be checked at all — `no_reference` (1.8-125).
   */
  | { kind: 'element_skipped'; atomId: string; reason: UnmeasuredReason | 'no_reference' | null }
  | { kind: 'diagnostic_done'; weak: string[] }
  | { kind: 'session_done'; reason: DoneReason };

export type SyllableArrow = 'up' | 'down' | 'level';

/**
 * A toneme as two syllables (plan 91, П-25): the stressed one and the next, each with where the
 * voice goes — in the reference and in the take. Computed by the server; drawn here as it is.
 */
export interface ToneSyllables {
  /** The two syllables as written (*jen*, *te*); null when the server could not split the word. */
  labels: [string, string] | null;
  reference: [SyllableArrow, SyllableArrow];
  learner: [SyllableArrow, SyllableArrow];
}

/**
 * Why a take measured nothing (plan 91, 1.8-123): too little voice, a file that could not be read,
 * the word not heard, a melody between the tonemes, a melody not traced.
 */
export type UnmeasuredReason = 'quiet' | 'unreadable' | 'not_heard' | 'between_tones' | 'melody_unclear';

export interface TakeVerdict {
  measured: boolean;
  passed: boolean | null;
  /** The kind of miss (`KJ:major`, `TONE:1`). */
  key: string | null;
  /** Why nothing was measured; null when measured, or from an engine before 1.8-123. */
  unmeasured: UnmeasuredReason | null;
}

/**
 * The take's loudness, one value 0..1 per `stepMs` (10, RMS) from the start of the recording — the axis
 * of the feedback's times (plan 91, 1.8-107, 1.8-121). Finer than media's 100 peaks of the whole take.
 */
export interface TakeEnvelope {
  stepMs: number;
  levels: number[];
}

export interface TakeResult {
  outcome: 'judged' | 'stopped' | 'retry';
  reason: string | null;
  verdict: TakeVerdict | null;
  feedback: Feedback | null;
  /** A sounds take's envelope; null for a toneme take or an engine before 1.8-107. */
  envelope: TakeEnvelope | null;
  /** `syllables` null — a syllable had too little voice (or an engine before П-25): the verdict line alone. */
  toneme: { tone: 1 | 2; verdict: string; syllables: ToneSyllables | null } | null;
  events: StepEvent[];
  session: SoundSession;
}

export type Rating = 'GOOD' | 'HARD' | 'AGAIN';

export interface SessionResult {
  score: number | null;
  doneReason: DoneReason | null;
  sounds: Array<{ atomId: string; status: SoundStatus; passes: number; fails: number; rating: Rating | null }>;
  diagnosticWeak: string[];
  flagged: string[];
}
