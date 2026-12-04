'use server';

import { revalidatePath } from 'next/cache';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import { tryAction } from '@/lib/result';
import type { StudentIntake, StudentIntakeInput } from '../types/intake';
import { intakeProblem } from '../lib/intake-rules';

/**
 * Saves the whole questionnaire in one request (plan 97, step 12). The first save marks onboarding
 * done. `timezone` is the browser's zone when the profile still has the service default — the
 * questionnaire does not ask it.
 */
export async function submitIntakeAction(
  input: StudentIntakeInput,
  options: { timezone?: string; inviteToken?: string } = {},
) {
  return tryAction(async (): Promise<StudentIntake> => {
    const problem = intakeProblem(input);
    if (problem) throw new AppError('validation', problem.code, problem);

    const saved = await serverFetch<StudentIntake>({
      service: 'profile',
      path: '/profiles/me/student/intake',
      method: 'PUT',
      body: input,
    });

    if (options.timezone) {
      // Best effort: the zone only tunes reminders and "today"; the questionnaire is already saved.
      await serverFetch({
        service: 'profile',
        path: '/profiles/me',
        method: 'PATCH',
        body: { timezone: options.timezone },
      }).catch(() => undefined);
    }

    if (options.inviteToken) {
      // The invitation that brought the learner here; a stale one must not undo the saved questionnaire.
      await acceptSchoolInvitation(options.inviteToken).catch(() => undefined);
    }

    revalidatePath('/', 'layout');
    return saved;
  });
}

/** Accepts a school's invitation for the signed-in learner (organization gives role and roster row). */
export async function acceptSchoolInvitation(token: string): Promise<void> {
  await serverFetch({
    service: 'organization',
    path: `/schools/invitations/${encodeURIComponent(token)}/accept`,
    method: 'POST',
  });
}
