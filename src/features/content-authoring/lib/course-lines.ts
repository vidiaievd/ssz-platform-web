import { COURSE_MESSAGES } from './course-messages';

const KEYS = {
  default: 'defaultInstructions',
  readAloud: 'readAloudInstructions',
  minimalPairs: 'minimalPairsInstructions',
  informationTransfer: 'informationTransferInstructions',
  inflectionTable: 'inflectionTableInstructions',
} as const;

export type CourseLine = keyof typeof KEYS;

type AuthoringMessages = { addLesson: Record<(typeof KEYS)[CourseLine], string> };

/**
 * The instruction a new exercise starts with, in the course's language of explanations
 * (platform plan 91, 1.8-182). A course without a language we have gets `uk`, the language the
 * content service then labels the line with.
 */
export async function courseLine(language: string | undefined, line: CourseLine): Promise<string> {
  const load = COURSE_MESSAGES[language ?? ''] ?? COURSE_MESSAGES['uk']!;
  return ((await load()).default as AuthoringMessages).addLesson[KEYS[line]];
}
