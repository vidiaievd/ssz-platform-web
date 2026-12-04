import { describe, expect, it } from 'vitest';

import en from '../../../../messages/en/Onboarding.json';
import nb from '../../../../messages/nb/Onboarding.json';
import ru from '../../../../messages/ru/Onboarding.json';
import uk from '../../../../messages/uk/Onboarding.json';
import {
  EXAMS_BY_LANGUAGE,
  INTAKE_LEVELS,
  LEARNER_GOALS,
  LEARNER_INTERESTS,
  OTHER_EXAM,
  WORK_FIELDS,
} from '@/lib/contracts/enums/learner-intake';

// The database keeps the codes and the screens word them (plan 97, Р12): a code added to
// @ssz/contracts must not reach a learner as a bare key.
const locales = { en, nb, ru, uk };
const exams = [...new Set([...Object.values(EXAMS_BY_LANGUAGE).flat(), OTHER_EXAM])];

function at(messages: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], messages);
}

describe.each(Object.entries(locales))('questionnaire codes worded in %s', (_, messages) => {
  it.each([
    ...LEARNER_GOALS.map((c) => `intake.goal.options.${c}`),
    ...exams.map((c) => `intake.goal.exams.options.${c}`),
    ...WORK_FIELDS.map((c) => `intake.goal.fields.options.${c}`),
    ...LEARNER_INTERESTS.map((c) => `intake.interests.options.${c}`),
    ...INTAKE_LEVELS.flatMap((c) => [`intake.level.options.${c}.title`, `intake.level.options.${c}.description`]),
  ])('%s', (path) => {
    expect(typeof at(messages, path)).toBe('string');
  });
});
