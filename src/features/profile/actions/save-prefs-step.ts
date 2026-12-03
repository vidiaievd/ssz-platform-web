'use server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import { tryAction } from '@/lib/result';

import { onboardingTutorSchema } from '../schemas/onboarding';
import type { OnboardingTutorValues } from '../schemas/onboarding';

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
      if (e instanceof AppError && e.code === 'conflict') {
        await serverFetch({ service: 'profile', path: '/profiles/me/tutor', method: 'PATCH', body });
        return;
      }
      throw e;
    }
  });
}
