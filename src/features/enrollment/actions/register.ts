'use server';

import { AppError } from '@/lib/errors';
import { tryAction } from '@/lib/result';
import { registerAction } from '@/features/auth/actions/register';
import { assertAdult } from '@/lib/enrollment/assert-adult';
import { studentRegisterSchema } from '../schemas/register';
import type { StudentRegisterInput } from '../schemas/register';
import type { EntryIntent } from '@/lib/enrollment/intent';
import { postRegisterPath } from '../lib/post-register-path';

export interface StudentRegisterResult {
  /** Where to redirect after registration. */
  redirectTo: string;
}

export async function studentRegisterAction(
  input: StudentRegisterInput,
  intent: EntryIntent,
): Promise<ReturnType<typeof tryAction<StudentRegisterResult>>> {
  return tryAction(async () => {
    const parsed = studentRegisterSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid input', parsed.error.flatten((i) => i.message));
    }

    // Adult checkpoint seam (no-op now; future: guardian flow for minors)
    assertAdult({ dateOfBirth: parsed.data.dateOfBirth });

    // Create the account — identical across all entry paths
    const authResult = await registerAction({
      email: parsed.data.email,
      password: parsed.data.password,
      passwordConfirm: parsed.data.passwordConfirm,
      acceptedTerms: parsed.data.acceptedTerms,
      role: 'student',
    });

    if (!authResult.ok) {
      throw new AppError(authResult.error.code, authResult.error.message, authResult.error.details);
    }

    return { redirectTo: postRegisterPath(intent) };
  });
}
