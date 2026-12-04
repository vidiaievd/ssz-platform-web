'use server';

import { getLocale } from 'next-intl/server';

import { AppError } from '@/lib/errors';
import { serverFetch } from '@/lib/api/server-fetcher';
import { writePendingInvite, writePendingVerifyEmail } from '@/lib/auth/cookies';
import { PRIVACY_VERSION, TERMS_VERSION } from '@/lib/legal/versions';
import { tryAction } from '@/lib/result';
import type { RegisterResponse } from '@/lib/api/generated/schemas';
import { registerSchema } from '../schemas';
import type { RegisterInput } from '../schemas';

/**
 * `POST auth/register` (plan 97, §3). The interface language goes along silently — the letters are
 * written in it — with the versions of the texts the person accepted and the age confirmation;
 * auth refuses a registration without them (422).
 */
export async function registerAction(input: RegisterInput & { inviteToken?: string }) {
  return tryAction(async () => {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid input', parsed.error.flatten((i) => i.message));
    }

    const { email, password, role } = parsed.data;
    const locale = await getLocale();

    const result = await serverFetch<RegisterResponse>({
      service: 'auth',
      path: '/auth/register',
      method: 'POST',
      body: {
        email,
        password,
        role: role ?? 'student',
        locale,
        clientType: 'web',
        consent: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION },
        ageConfirmed: true,
      },
      anonymous: true,
    });

    await writePendingVerifyEmail(email);
    if (input.inviteToken) {
      await writePendingInvite(input.inviteToken);
    }

    return { userId: result.userId, email: result.email };
  });
}
