import type { ExerciseInstruction } from '../types';

/** Which language to read an instruction in; every field is optional. */
export interface InstructionLanguages {
  /** The learner's explanation language, when known and asked for. */
  learnerLanguage?: string | null;
  /** The language the exercise's texts are written in (`sourceLanguage` of the answer). */
  sourceLanguage?: string | null;
}

/**
 * The instruction row to show: the learner's language, then the exercise's own
 * language, then `en`, then whatever comes first. The same order the server
 * answers in (plan 100, Р4), so a list ordered by the server and one that is
 * not give the same line. Never picks by label alone for the last step — `[0]`
 * is only the fallback.
 */
export function pickInstruction(
  instructions: ExerciseInstruction[] | null | undefined,
  languages: InstructionLanguages = {},
): ExerciseInstruction | null {
  if (!instructions?.length) return null;
  for (const lang of [languages.learnerLanguage, languages.sourceLanguage, 'en']) {
    if (!lang) continue;
    const hit = instructions.find((i) => i.instructionLanguage === lang);
    if (hit) return hit;
  }
  return instructions[0] ?? null;
}

/**
 * The primary instruction text for an exercise. The backend models instructions
 * as a per-language sub-resource list; see {@link pickInstruction} for the choice.
 */
export function primaryInstructionText(
  instructions?: ExerciseInstruction[] | null,
  languages?: InstructionLanguages,
): string | null {
  return pickInstruction(instructions, languages)?.instructionText ?? null;
}

/**
 * The hint for an exercise, from the same entry as the instruction. Shown when
 * a first attempt misses, so the learner has something to work with on the next
 * try that is not the answer itself.
 */
export function primaryHintText(
  instructions?: ExerciseInstruction[] | null,
  languages?: InstructionLanguages,
): string | null {
  return pickInstruction(instructions, languages)?.hintText ?? null;
}
