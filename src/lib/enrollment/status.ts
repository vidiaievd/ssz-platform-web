import type {
  MembershipStatus,
  Membership,
  PlacementResult,
  SchoolOnboardingSettings,
} from '@/features/enrollment/types';
import type { ISODate } from '@/features/groups/types';

export type OnboardingStep = 'availability' | 'ageBand' | 'interview';

/**
 * Returns the ordered list of onboarding steps required by these settings. There is no level test
 * to give yet, so `placement.mode` adds none whatever a school has stored (plan 91, 1.8-212); the
 * test of plan 105 (У4) brings the step back.
 */
export function onboardingSteps(s: SchoolOnboardingSettings): OnboardingStep[] {
  const steps: OnboardingStep[] = [];
  if (s.availability.collect) steps.push('availability');
  if (s.ageBands.collect) steps.push('ageBand');
  if (s.interview.required) steps.push('interview');
  return steps;
}

const ALLOWED_TRANSITIONS: Record<MembershipStatus, MembershipStatus[]> = {
  pending: ['onboarding', 'rejected'],
  onboarding: ['placement-review'],
  'placement-review': ['active', 'rejected'],
  active: ['left'],
  rejected: [],
  left: [],
};

/** Pure guard — same logic used by BFF to re-validate transitions. */
export function canTransition(from: MembershipStatus, to: MembershipStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Derives the next status after onboarding steps are complete.
 * `active` is only reachable via admin group assignment from `placement-review` —
 * completing onboarding never grants access directly, even for auto-place schools.
 */
export function resolveNextStatus(
  _m: Membership,
  _s: SchoolOnboardingSettings,
): MembershipStatus {
  return 'placement-review';
}

/** True when platform placement result is fresh enough to reuse for a school. */
export function canReusePlatform(
  p: PlacementResult | undefined,
  s: SchoolOnboardingSettings,
  now: ISODate,
): boolean {
  if (!s.placement.reusePlatformResult) return false;
  if (!p) return false;
  if (!s.placement.maxResultAgeDays) return true;
  const takenMs = new Date(p.takenAt).getTime();
  const nowMs = new Date(now).getTime();
  const ageDays = (nowMs - takenMs) / (1000 * 60 * 60 * 24);
  return ageDays <= s.placement.maxResultAgeDays;
}
