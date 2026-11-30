import { describe, expect, it } from 'vitest';

import type { Entitlements } from '../types';
import { onFreeOwnPlan } from './free-plan';

const base: Entitlements = {
  account: { type: 'user', externalId: 'u1' },
  subscription: null,
  features: {},
  validUntil: '2026-12-30T00:00:00.000Z',
  version: 1,
};

describe('onFreeOwnPlan', () => {
  it('is true for a learner with no subscription', () => {
    expect(onFreeOwnPlan(base)).toBe(true);
  });

  // Plan 91, finding 1.8-17: the registration opens a subscription to the free plan.
  it('is true for a learner subscribed to the free plan', () => {
    expect(
      onFreeOwnPlan({
        ...base,
        subscription: { status: 'active', periodEnd: null },
        plan: { code: 'free_individual', version: 3 },
      }),
    ).toBe(true);
  });

  it('is false on a paid or trial plan, for a workspace, and when nothing is known', () => {
    expect(
      onFreeOwnPlan({ ...base, subscription: { status: 'active', periodEnd: null }, plan: { code: 'student_plus', version: 3 } }),
    ).toBe(false);
    expect(
      onFreeOwnPlan({ ...base, subscription: { status: 'trial', periodEnd: null }, plan: { code: 'free_individual', version: 3 } }),
    ).toBe(false);
    expect(onFreeOwnPlan({ ...base, subscription: { status: 'active', periodEnd: null } })).toBe(false);
    expect(onFreeOwnPlan({ ...base, account: { type: 'workspace', externalId: 's1' } })).toBe(false);
    expect(onFreeOwnPlan(null)).toBe(false);
  });
});
