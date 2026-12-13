import type { TakeVerdict } from './types';

/** A key of `Pronunciation.verdict.why`. */
export type WhyLine = NonNullable<TakeVerdict['unmeasured']> | 'not_heard_alone';

/**
 * Why a take measured nothing, as the verdict says it (plan 91, 1.8-123) — or null: measured, an engine
 * before 1.8-123, or a melody between the tonemes, which has its tone line already. A word said alone
 * (plan 91, Ф5 / F1) has no phrase around it, so «not heard» speaks of the word only (1.8-155).
 */
export function whyLine(verdict: TakeVerdict | null, hasToneLine: boolean, framed: boolean): WhyLine | null {
  if (verdict === null || verdict.measured || verdict.unmeasured === null || hasToneLine) return null;
  return verdict.unmeasured === 'not_heard' && !framed ? 'not_heard_alone' : verdict.unmeasured;
}
