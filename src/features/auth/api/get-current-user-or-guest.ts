import 'server-only';

import { isAppError } from '@/lib/errors';

import type { CurrentUser } from '../types/current-user';
import { getCurrentUser } from './get-current-user';

/**
 * For pages open to everybody — the public site, sign-in, an invitation, a school's own page: an
 * auth service that does not answer shows them as to a guest instead of taking them down with it
 * (plan 91, 1.8-226). Signed-in pages use `getCurrentUser`, which reports the outage.
 */
export async function getCurrentUserOrGuest(): Promise<CurrentUser | null> {
  try {
    return await getCurrentUser();
  } catch (e) {
    if (isAppError(e) && e.code === 'upstream_unavailable') return null;
    throw e;
  }
}
