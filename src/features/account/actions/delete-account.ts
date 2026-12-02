'use server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { clearAuthCookies } from '@/lib/auth/cookies';
import { AppError } from '@/lib/errors';

/** Why auth-service refused the request, for the screen to say in words. */
export type DeletionRefusal = 'wrong_password' | 'contact_support' | 'locked';

export type DeleteAccountResult =
  | { ok: true; purgeAfter: string }
  | { ok: false; refusal: DeletionRefusal | 'failed' };

type DeletionReceipt = { deletionRequestedAt: string; purgeAfter: string };

function refusalOf(e: unknown): DeletionRefusal | null {
  if (!(e instanceof AppError)) return null;
  const code = (e.details as { code?: unknown } | null | undefined)?.code;
  if (code === 'INVALID_PASSWORD') return 'wrong_password';
  if (code === 'CONTACT_SUPPORT') return 'contact_support';
  if (code === 'ACCOUNT_LOCKED') return 'locked';
  return null;
}

/**
 * auth-service `DELETE /auth/me` with the password checked again (plan 91, 1.8-54; the phone
 * has had it since VoxOrd plan 07). Every session ends on the server at once, so this browser's
 * cookies go too; the account is erased after the grace period unless the learner signs in.
 */
export async function deleteAccountAction(password: string): Promise<DeleteAccountResult> {
  if (!password) return { ok: false, refusal: 'wrong_password' };
  try {
    const receipt = await serverFetch<DeletionReceipt>({
      service: 'auth',
      path: '/auth/me',
      method: 'DELETE',
      body: { password },
    });
    await clearAuthCookies();
    return { ok: true, purgeAfter: receipt.purgeAfter };
  } catch (e) {
    return { ok: false, refusal: refusalOf(e) ?? 'failed' };
  }
}
