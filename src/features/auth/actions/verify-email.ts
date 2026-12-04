'use server';

import { AppError } from '@/lib/errors';
import { serverFetch } from '@/lib/api/server-fetcher';
import {
  clearPendingInvite,
  clearPendingVerifyEmail,
  readPendingInvite,
  readPendingVerifyEmail,
  writeAuthCookies,
} from '@/lib/auth/cookies';
import { tryAction } from '@/lib/result';
import type { AuthTokensResponse } from '@/lib/api/generated/schemas';

export type VerifyEmailResult =
  | {
      roles: string[];
      /** Set when a pending invite was auto-accepted; client should redirect here. */
      acceptedInviteRedirect?: string;
      signInRequired?: false;
    }
  /**
   * The link opens a session only once, and never past 2FA (plan 91, 1.8-6): auth answers
   * 409 `EMAIL_ALREADY_VERIFIED` / `SIGN_IN_REQUIRED` and the screen sends the user to sign in.
   */
  | { signInRequired: true };

/**
 * What the six-digit code (plan 97, step 11) comes back with. A session opens only on `session`;
 * `invalid` keeps the code with the tries it has left, `expired` asks for a new letter (the code
 * ran out of time or tries, or was never sent), `unavailable` means the code store is down — the
 * link in the letter still works.
 */
export type VerifyCodeResult =
  | { kind: 'session'; roles: string[]; acceptedInviteRedirect?: string }
  | { kind: 'sign_in_required' }
  | { kind: 'invalid'; attemptsLeft: number }
  | { kind: 'expired' }
  | { kind: 'unavailable' };

const SIGN_IN_REQUIRED_CODES = new Set(['EMAIL_ALREADY_VERIFIED', 'SIGN_IN_REQUIRED']);

function problemCode(e: unknown): string | null {
  if (!(e instanceof AppError)) return null;
  const code = (e.details as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'string' ? code : null;
}

function isSignInRequired(e: unknown): boolean {
  if (!(e instanceof AppError) || e.code !== 'conflict') return false;
  const code = problemCode(e);
  return code !== null && SIGN_IN_REQUIRED_CODES.has(code);
}

/**
 * The confirmed address got its tokens: write the session, read the roles and accept the invite
 * the registration left behind. One path for the link and the code.
 */
async function openVerifiedSession(
  tokens: AuthTokensResponse,
): Promise<{ roles: string[]; acceptedInviteRedirect?: string }> {
  await writeAuthCookies({
    accessToken: tokens.accessToken!,
    refreshToken: tokens.refreshToken!,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
  });
  await clearPendingVerifyEmail();

  const me = await serverFetch<{ roles: string[] }>({
    service: 'auth',
    path: '/auth/me',
    anonymous: true,
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
  const roles = me.roles ?? [];

  // Auto-accept the pending invite (the token survived the email round trip in an httpOnly cookie).
  const pendingInviteToken = await readPendingInvite();
  if (pendingInviteToken) {
    try {
      await serverFetch({
        service: 'organization',
        path: `/schools/invitations/${pendingInviteToken}/accept`,
        method: 'POST',
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      });
      await clearPendingInvite();
      // Redirect to workspace resolver — it will pick up the new school membership.
      return { roles, acceptedInviteRedirect: '/school' };
    } catch {
      // Accept failed (already accepted, revoked, expired) — clear cookie and proceed normally.
      await clearPendingInvite();
    }
  }

  return { roles };
}

export async function verifyEmailConfirmAction(token: string) {
  return tryAction(async (): Promise<VerifyEmailResult> => {
    if (!token) throw new AppError('validation', 'Token is required');

    let tokens: AuthTokensResponse;
    try {
      tokens = await serverFetch<AuthTokensResponse>({
        service: 'auth',
        path: '/auth/email/verify/confirm',
        method: 'POST',
        body: { token },
        anonymous: true,
      });
    } catch (e) {
      if (isSignInRequired(e)) return { signInRequired: true };
      throw e;
    }

    return openVerifiedSession(tokens);
  });
}

/** The address the screen speaks for: the one typed in, else the one registration left in a cookie. */
async function addressOf(email: string | undefined): Promise<string> {
  const address = email?.trim() || (await readPendingVerifyEmail());
  if (!address) throw new AppError('validation', 'Email is required');
  return address;
}

/** `POST auth/email/verify/code` — the code from the letter opens a web session (plan 97, step 11). */
export async function verifyEmailCodeAction(input: { code: string; email?: string }) {
  return tryAction(async (): Promise<VerifyCodeResult> => {
    if (!/^\d{6}$/.test(input.code)) throw new AppError('validation', 'The code is six digits');
    const email = await addressOf(input.email);

    let tokens: AuthTokensResponse;
    try {
      tokens = await serverFetch<AuthTokensResponse>({
        service: 'auth',
        path: '/auth/email/verify/code',
        method: 'POST',
        body: { email, code: input.code, clientType: 'web' },
        anonymous: true,
        expectedErrorStatuses: [400, 409, 503],
      });
    } catch (e) {
      if (isSignInRequired(e)) {
        await clearPendingVerifyEmail();
        return { kind: 'sign_in_required' };
      }
      switch (problemCode(e)) {
        case 'VERIFICATION_CODE_INVALID': {
          const left = (e as AppError).details as { attemptsLeft?: unknown };
          return { kind: 'invalid', attemptsLeft: typeof left.attemptsLeft === 'number' ? left.attemptsLeft : 0 };
        }
        case 'VERIFICATION_CODE_EXPIRED':
          return { kind: 'expired' };
        case 'VERIFICATION_CODE_UNAVAILABLE':
          return { kind: 'unavailable' };
        default:
          throw e;
      }
    }

    return { kind: 'session', ...(await openVerifiedSession(tokens)) };
  });
}

/**
 * Sends the letter again — a new code and link. `POST auth/email/verify/resend` needs no session
 * (the person has none yet) and always answers 204: auth sends nothing to an unknown or confirmed
 * address, nor within 60 seconds of the last letter.
 */
export async function resendVerificationAction(email?: string) {
  return tryAction(async () => {
    await serverFetch({
      service: 'auth',
      path: '/auth/email/verify/resend',
      method: 'POST',
      body: { email: await addressOf(email) },
      anonymous: true,
    });
  });
}
