'use server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import { tryAction } from '@/lib/result';

import { onboardingTutorSchema } from '../schemas/onboarding';
import type { OnboardingTutorValues, ProficiencyLevel } from '../schemas/onboarding';

/**
 * The profile page, invitations and the completeness meter read the teaching profile (CEFR
 * levels); the tutor step writes the older tutor profile (proficiency). Until one scale wins
 * (OPEN-QUESTIONS, plan 91 finding 1.8-131) the step writes both, so a tutor who named a
 * language at sign-up finds it on the profile page.
 */
const CEFR_OF_PROFICIENCY: Record<ProficiencyLevel, string> = {
  NATIVE: 'C2',
  FLUENT: 'C2',
  ADVANCED: 'C1',
  INTERMEDIATE: 'B2',
};

/** Creates whatever is missing; 409 is "already there", so a repeated step is harmless. */
async function mirrorToTeachingProfile(languages: OnboardingTutorValues['teachingLanguages']) {
  if (languages.length === 0) return;
  const ignoreConflict = (e: unknown) => {
    if (!(e instanceof AppError && e.code === 'conflict')) throw e;
  };
  await serverFetch({ service: 'profile', path: '/profiles/me/teaching', method: 'POST', body: {} }).catch(
    ignoreConflict,
  );
  for (const lang of languages) {
    await serverFetch({
      service: 'profile',
      path: '/profiles/me/teaching/languages',
      method: 'POST',
      body: { code: lang.code, level: CEFR_OF_PROFICIENCY[lang.proficiency] },
    }).catch(ignoreConflict);
  }
}

export async function saveTutorStepAction(input: OnboardingTutorValues) {
  return tryAction(async () => {
    const parsed = onboardingTutorSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid input', parsed.error.flatten((i) => i.message));
    }

    const body = {
      teachingLanguages: parsed.data.teachingLanguages,
      hourlyRate: parsed.data.hourlyRate ?? null,
      specializations: parsed.data.specializations ?? [],
    };

    try {
      await serverFetch({ service: 'profile', path: '/profiles/me/tutor', method: 'POST', body });
    } catch (e) {
      // 409 means the tutor profile already exists — update it instead.
      if (!(e instanceof AppError && e.code === 'conflict')) throw e;
      await serverFetch({ service: 'profile', path: '/profiles/me/tutor', method: 'PATCH', body });
    }
    await mirrorToTeachingProfile(parsed.data.teachingLanguages);
  });
}
