'use server';

import { tryAction } from '@/lib/result';

import { baseLanguageOf } from '../lib/base-language';
import { courseLine } from '../lib/course-lines';

/**
 * The generic instruction for an exercise about to be added to a container, in the language the
 * container is explained in — the picker knows only the author's interface language.
 */
export async function defaultInstructionAction(containerId: string) {
  return tryAction(async () => courseLine(await baseLanguageOf(containerId), 'default'));
}
