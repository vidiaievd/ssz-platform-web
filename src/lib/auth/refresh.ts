import 'server-only';

import type { AuthTokensResponse } from '@/lib/api/generated/schemas';
import { env } from '@/lib/env';

import {
  canWriteAuthCookies,
  clearAuthCookies,
  readRefreshToken,
  writeAuthCookies,
} from './cookies';
import { resolveServiceUrl } from '../api/services';

/**
 * How a refresh ended. `refused` — there is no session to renew here: no refresh token, one the
 * auth service turned down, or a render that could not keep the result. `unavailable` — nobody
 * said anything about the token (no connection, a timeout, 5xx, 429): the session is as good as it
 * was, the cookies stay, and the caller reports an outage instead of a sign-out (plan 91, 1.8-224).
 */
export type RefreshOutcome = 'refreshed' | 'refused' | 'unavailable';

type Exchange =
  | { outcome: 'issued'; tokens: AuthTokensResponse }
  | { outcome: 'refused' | 'unavailable' };

/*
  Exchanges under way in this process, by the refresh token they trade in. Requests of one browser
  that hit a 401 together share one exchange; two users never do (plan 91, 1.8-225 — one lock for
  everybody told the second user "refreshed" without giving them any cookies). Only the exchange is
  shared: cookies belong to a request, so every caller writes its own.
*/
const inflight = new Map<string, Promise<Exchange>>();

function exchange(refreshToken: string): Promise<Exchange> {
  const running = inflight.get(refreshToken);
  if (running) return running;
  const started = requestExchange(refreshToken).finally(() => inflight.delete(refreshToken));
  inflight.set(refreshToken, started);
  return started;
}

export async function attemptRefresh(): Promise<RefreshOutcome> {
  const refreshToken = await readRefreshToken();
  if (!refreshToken) {
    await tryClearAuthCookies();
    return 'refused';
  }

  /*
    Refuse to refresh where the result cannot be kept.

    A refresh is a rotation: auth-service revokes the token it was handed and issues a new
    one. During a Server Component render `cookies().set` throws, so the new pair would be
    dropped on the floor while the old one is already dead — and the next request would
    present a revoked token, which auth-service reads as theft and answers by revoking the
    entire family. One page rendered a moment too late would end every session the user
    has, on every device.

    So the capability is checked first and the request is not made at all. The render then
    behaves as it did when the token was simply expired — the caller sends the visitor to
    the login page — and the session the browser holds is left intact for the next Route
    Handler, which can refresh it properly.
  */
  if (!(await canWriteAuthCookies())) return 'refused';

  const result = await exchange(refreshToken);
  if (result.outcome === 'refused') await tryClearAuthCookies();
  if (result.outcome !== 'issued') return result.outcome;

  const { tokens } = result;
  await writeAuthCookies({
    accessToken: tokens.accessToken!,
    refreshToken: tokens.refreshToken!,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
  });
  return 'refreshed';
}

/** Never throws: every failure is an outcome. */
async function requestExchange(refreshToken: string): Promise<Exchange> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(`${resolveServiceUrl('auth')}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (res.status === 429 || res.status >= 500) return { outcome: 'unavailable' };
    if (!res.ok) return { outcome: 'refused' };
    return { outcome: 'issued', tokens: (await res.json()) as AuthTokensResponse };
  } catch {
    // The token may have been exchanged with the answer lost on the way; auth-service takes the
    // old one again for a minute (1.8-216).
    return { outcome: 'unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}

// cookies().delete() is only allowed in Server Actions and Route Handlers.
// When attemptRefresh() is called during Server Component rendering (e.g. from
// getCurrentUser), the clear is skipped — stale cookies expire on their own.
async function tryClearAuthCookies(): Promise<void> {
  try {
    await clearAuthCookies();
  } catch {
    // not a Server Action / Route Handler context — ignore
  }
}
