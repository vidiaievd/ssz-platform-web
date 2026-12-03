import type { EntryIntent } from '@/lib/enrollment/intent';

/**
 * Where a learner lands once the address is confirmed. Right after registration there is no
 * session yet, so every path passes the "check your email" screen first; this is its `next`.
 * `undefined` = the role's own start (the student onboarding); an invited learner gets the accepted
 * invite's own redirect from the confirmation instead.
 */
export function postVerifyNext(intent: EntryIntent): string | undefined {
  if (intent.kind === 'join_school') {
    // The membership is applied for on the school page once the learner is signed in.
    return `/s/${intent.schoolSlug}?registered=true`;
  }
  return undefined;
}
