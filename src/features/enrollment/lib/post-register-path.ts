import type { EntryIntent } from '@/lib/enrollment/intent';

/**
 * Where a learner goes right after the account is created. The address is not confirmed yet and
 * there is no session, so every path passes the "check your email" screen first; `next` is where
 * the confirmation link lands afterwards (none = the role's start, the student onboarding).
 */
export function postRegisterPath(intent: EntryIntent): string {
  if (intent.kind === 'join_school') {
    // The membership is applied for on the school page once the learner is signed in.
    const next = `/s/${intent.schoolSlug}?registered=true`;
    return `/verify-email?next=${encodeURIComponent(next)}`;
  }
  // `invited`: the confirmation answers with the accepted invite's own redirect.
  return '/verify-email';
}
