import type { Feedback, FeedbackAtom, FeedbackWord, PrecheckRemaining, PrecheckResult } from './types';

/**
 * The reading side of «Check» before hand-in (platform plan 84): which exercises have one, and
 * what a result says. Nothing here asks the server or draws anything.
 */

/**
 * Templates the engine rehearses (its `precheckCapability`, Q3): the two with a free reading
 * against the key, and the three only a model can read. Everything checked on the spot — gaps,
 * choices — is left out: a rehearsal there would hand over the answer. `read_aloud` has none
 * (OPEN-QUESTIONS П-9, as on the phone): a whole-take «Check» beside each sentence's «Say» was a
 * second, costlier way to the same answer; the sentence drill is its rehearsal.
 */
export function precheckCapable(templateCode: string): boolean {
  switch (templateCode) {
    case 'translate_to_target':
    case 'translate_from_target':
    case 'error_correction':
    case 'writing_task':
    case 'short_answer':
      return true;
    default:
      return false;
  }
}

export type PrecheckLine =
  | 'keySettles'
  | 'exerciseLimit'
  | 'learnerLimit'
  | 'poolEmpty'
  | 'planEmpty'
  | 'emptyAnswer'
  | 'aiOff'
  | 'notReady'
  | 'failed';

/** What a finished check puts on screen besides (or instead of) the model's remarks. */
export type PrecheckNotice =
  /** The model answered: draw its remarks. */
  | { kind: 'remarks' }
  /** Nothing to draw but a line: the key settled it, a limit was hit, the model failed. */
  | { kind: 'line'; key: PrecheckLine }
  /** Only the free half ran, and this school's learners do not ask a model. */
  | { kind: 'none' };

/**
 * `ownPlan` — the learner rehearses on their own plan, not a school's (plan 91, step 1a.2): a
 * spent pool is then their plan's credits, and there is no school and no teacher to name
 * (plan 91, 1.8-25).
 */
export function noticeOf(result: PrecheckResult, ownPlan = false): PrecheckNotice {
  const ai = result.ai;
  switch (ai.status) {
    case 'ok':
      return result.feedback !== null || result.reading !== null
        ? { kind: 'remarks' }
        : { kind: 'line', key: 'failed' };
    case 'failed':
      return {
        kind: 'line',
        key:
          ai.errorCode === 'recording_not_ready' || ai.errorCode === 'recording_missing'
            ? 'notReady'
            : 'failed',
      };
    case 'refused':
      if (ai.reason === 'exercise_limit') return { kind: 'line', key: 'exerciseLimit' };
      if (ai.reason === 'learner_limit') return { kind: 'line', key: 'learnerLimit' };
      if (ai.reason === 'pool_empty')
        return { kind: 'line', key: ownPlan ? 'planEmpty' : 'poolEmpty' };
      // Only a blank draft is the learner's to fix; any other `unaskable` is the author's
      // exercise leaving a model nothing to read (plan 91, 1.8-62).
      if (ai.reason === 'unaskable') {
        return {
          kind: 'line',
          key: ai.detail === undefined || ai.detail === 'empty_answer' ? 'emptyAnswer' : 'aiOff',
        };
      }
      return { kind: 'line', key: 'failed' };
    case 'not_asked':
      return ai.reason === 'key_settles' ? { kind: 'line', key: 'keySettles' } : { kind: 'none' };
  }
}

/** Another check of this exercise is worth offering: the limit is not known to be spent. */
export function mayAskAgain(remaining: PrecheckRemaining | null): boolean {
  return remaining === null || remaining.exercise === null || remaining.exercise > 0;
}

/**
 * «N checks left» — the smaller of the exercise's and the month's, since either ends the asking.
 * The exercise's count is exact; the month's is an estimate from this month's average check, so
 * `approx` says which one is the smaller. `null` when neither is limited (or none was read): then
 * nothing is promised.
 */
export function checksLeft(
  remaining: PrecheckRemaining | null,
): { count: number; approx: boolean } | null {
  if (remaining === null) return null;
  const { exercise, learnerChecksApprox: month } = remaining;
  if (exercise === null && month === null) return null;
  if (month === null || (exercise !== null && exercise <= month))
    return { count: exercise as number, approx: false };
  return { count: month, approx: true };
}

/**
 * The «N checks left» line under a result. A refusal for a spent plan, month or exercise says
 * itself that nothing is left; the exercise's own counter would contradict it ("Осталось
 * проверок: 3" under "the plan's checks are over", plan 91, 1.8-53), so no line then.
 */
export function checksLeftOf(result: PrecheckResult): { count: number; approx: boolean } | null {
  const { ai } = result;
  if (ai.status === 'refused' && SPENT_REASONS.has(ai.reason)) return null;
  return checksLeft(result.remaining);
}

const SPENT_REASONS: ReadonlySet<string> = new Set(['pool_empty', 'learner_limit', 'exercise_limit']);

export type AccuracyBand = 'good' | 'fair' | 'low';

/** Bands of a word's score; the provider's own scale is 0–100. */
export function accuracyBand(accuracy: number): AccuracyBand {
  return accuracy >= 80 ? 'good' : accuracy >= 50 ? 'fair' : 'low';
}

export interface PassageWords {
  passageIndex: number | null;
  words: FeedbackWord[];
}

/** The words heard, grouped by the passage they were read in, in the order heard. */
export function wordsByPassage(feedback: Feedback): PassageWords[] {
  const groups: PassageWords[] = [];
  for (const word of feedback.words) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.passageIndex === word.passageIndex) last.words.push(word);
    else groups.push({ passageIndex: word.passageIndex, words: [word] });
  }
  return groups;
}

/**
 * The rules the remarks point at, once each in the order first named (platform plan 85,
 * step 8). Three remarks on one rule are one rule to revisit.
 */
export function rulesToRevisit(feedback: Feedback): FeedbackAtom[] {
  const seen = new Set<string>();
  const rules: FeedbackAtom[] = [];
  for (const item of feedback.items) {
    if (item.atom === null || seen.has(item.atom.atomId)) continue;
    seen.add(item.atom.atomId);
    rules.push(item.atom);
  }
  return rules;
}
