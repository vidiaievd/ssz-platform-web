import 'server-only';

import { cache } from 'react';

import { readAccessToken } from '@/lib/auth/cookies';
import { attemptRefresh } from '@/lib/auth/refresh';
import { decodeJwtPayload } from '@/lib/auth/decode-jwt';
import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError, SERVICE_UNAVAILABLE_DIGEST, type AppErrorCode } from '@/lib/errors';
import type { UserRolesResponse } from '@/lib/api/generated/schemas';
import type { CurrentUser } from '../types/current-user';

/** The auth service did not answer, or not about the session: nothing is known about the user. */
const OUTAGE: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  'upstream_unavailable',
  'timeout',
  'rate_limited',
]);

function outage(cause?: unknown): AppError {
  return Object.assign(
    new AppError('upstream_unavailable', 'The auth service did not answer', null, cause),
    { digest: SERVICE_UNAVAILABLE_DIGEST },
  );
}

/**
 * The signed-in user, or `null` when nobody is signed in. Throws `upstream_unavailable` when the
 * auth service does not answer: that is not a sign-out, and taking it for one sent people with a
 * good session to the login page (plan 91, 1.8-226). A page open to everybody uses
 * `getCurrentUserOrGuest` instead.
 */
export const getCurrentUser = cache(async function (): Promise<CurrentUser | null> {
  let token = await readAccessToken();

  if (!token) {
    // Access token cookie missing (expired) — try silent refresh before giving up.
    const refreshed = await attemptRefresh();
    // Not "signed out": the auth service did not answer, and the session is still there. Only a
    // Route Handler or a Server Action gets here — a render never asks for the exchange.
    if (refreshed === 'unavailable') throw outage();
    if (refreshed === 'refused') return null;
    token = await readAccessToken();
    if (!token) return null;
  }

  // Decode JWT payload for email_verified + sub (userId) claims — routing only.
  const payload = decodeJwtPayload(token);
  const emailVerified =
    typeof payload?.email_verified === 'boolean' ? payload.email_verified : undefined;
  const userId = typeof payload?.sub === 'string' ? payload.sub : undefined;
  const email = typeof payload?.email === 'string' ? payload.email : undefined;

  try {
    const data = await serverFetch<UserRolesResponse>({
      service: 'auth',
      path: '/auth/roles',
    });
    return { roles: data.roles ?? [], emailVerified, userId, email };
  } catch (e) {
    if (e instanceof AppError && OUTAGE.has(e.code)) throw outage(e);
    return null;
  }
});
