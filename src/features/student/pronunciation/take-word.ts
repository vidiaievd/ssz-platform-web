import type { SessionStep } from './types';

/**
 * The one word a take is judged on — what the verdict sets against the word alone (plan 91, П-24).
 * A phrase has none: its line is heard as a whole.
 */
export function takeWord(step: SessionStep | null): string | null {
  if (step === null) return null;
  if (step.phase === 'diagnostic') return step.word;
  if (step.element.kind === 'phrase') return null;
  return step.say ?? (step.element.kind === 'word' ? step.element.word : null);
}
