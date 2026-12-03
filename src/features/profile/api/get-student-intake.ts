import 'server-only';

import { serverFetch } from '@/lib/api/server-fetcher';
import type { StudentIntake } from '../types/intake';

/**
 * The learner's questionnaire (plan 97). A learner without a student part gets an empty one with
 * `onboardingCompletedAt: null` (not a 404). `null` here = could not be read — callers must not
 * treat that as "not onboarded", or a profile outage would loop everyone through onboarding.
 */
export async function getStudentIntake(): Promise<StudentIntake | null> {
  try {
    return await serverFetch<StudentIntake>({ service: 'profile', path: '/profiles/me/student/intake' });
  } catch {
    return null;
  }
}
