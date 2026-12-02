import type { Entitlements } from '../types';

/** Codes of the free plans of the two audiences (subscription-service seed: `free_<audience>`). */
const FREE_PLAN = /^free_/;

/**
 * Whether these rights are a learner's own free plan: an account of type `user` with no open
 * subscription, or one on a free plan. Unknown (no rights read) → false: when unsure, say nothing.
 *
 * A learner registered after plan 78 has a subscription to `free_individual`; reading «free» as
 * «no subscription» hid the Plus line from every free learner (plan 91, finding 1.8-17).
 */
export function onFreeOwnPlan(entitlements: Entitlements | null): boolean {
  if (entitlements === null || entitlements.account.type !== 'user') return false;
  if (entitlements.subscription === null) return true;
  const code = entitlements.plan?.code;
  return typeof code === 'string' && FREE_PLAN.test(code) && entitlements.subscription.status !== 'trial';
}
