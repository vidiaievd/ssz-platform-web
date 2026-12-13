import { describe, expect, it } from 'vitest';

import { MARKETING_FLAGS } from './flags';
import { isPlanShown, PLANS, PLANS_BY_AUDIENCE } from './pricing';
import { dashboardPathFor, MARKETING_ROUTES, SITEMAP_PRIORITY } from './routes';

describe('pricing', () => {
  it('keys every plan by its own id', () => {
    for (const [id, plan] of Object.entries(PLANS)) expect(plan.id).toBe(id);
  });

  it('gives a yearly price of at most twelve months', () => {
    for (const plan of Object.values(PLANS)) {
      if (plan.price?.year != null)
        expect(plan.price.year).toBeLessThanOrEqual(plan.price.month * 12);
    }
  });

  it('keeps learner prices with VAT and workspace prices without (plan 93 §4.1)', () => {
    for (const id of PLANS_BY_AUDIENCE.student) expect(PLANS[id].vat).toBe('included');
    for (const id of [...PLANS_BY_AUDIENCE.tutor, ...PLANS_BY_AUDIENCE.school]) {
      expect(PLANS[id].vat).toBe('excluded');
    }
  });

  it('hides an announced plan until its flag is on', () => {
    expect(isPlanShown(PLANS.exam, MARKETING_FLAGS)).toBe(MARKETING_FLAGS.examTrack);
    expect(isPlanShown(PLANS.exam, { ...MARKETING_FLAGS, examTrack: true })).toBe(true);
    expect(isPlanShown(PLANS.plus, MARKETING_FLAGS)).toBe(true);
  });
});

describe('routes', () => {
  it('weighs every public page for the sitemap', () => {
    expect(Object.keys(SITEMAP_PRIORITY).sort()).toEqual(Object.keys(MARKETING_ROUTES).sort());
  });

  it('sends teachers to the school side and everyone else to learning', () => {
    expect(dashboardPathFor(['tutor'])).toBe('/school');
    expect(dashboardPathFor(['student', 'school_admin'])).toBe('/school');
    expect(dashboardPathFor(['student'])).toBe('/student/dashboard');
    expect(dashboardPathFor([])).toBe('/student/dashboard');
  });
});
