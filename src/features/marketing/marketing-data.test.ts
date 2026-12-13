import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MARKETING_FLAGS } from './flags';
import {
  isPlanShown,
  parsePricingAudience,
  PLANS,
  PLANS_BY_AUDIENCE,
  yearlyFreeMonths,
} from './pricing';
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

describe('pricing page data', () => {
  it('reads the tab of `?for=`, the learner’s by default', () => {
    expect(parsePricingAudience('tutor')).toBe('tutor');
    expect(parsePricingAudience('school')).toBe('school');
    expect(parsePricingAudience(undefined)).toBe('student');
    expect(parsePricingAudience('teachers')).toBe('student');
    expect(parsePricingAudience(['tutor', 'school'])).toBe('student');
  });

  it('counts twelve for the price of ten as two months free (plan 93 §4.1 p. 7)', () => {
    expect(yearlyFreeMonths(PLANS.plus)).toBe(2);
    expect(yearlyFreeMonths(PLANS.free)).toBe(0);
    expect(yearlyFreeMonths(PLANS.exam)).toBe(0);
  });

  it('writes no price of `pricing.ts` into a translation (spec 20 §3.4)', () => {
    const prices = new Set<number>();
    for (const plan of Object.values(PLANS)) {
      if (plan.price?.month) prices.add(plan.price.month);
      if (plan.price?.year) prices.add(plan.price.year);
    }
    const messages = join(process.cwd(), 'messages');
    for (const locale of readdirSync(messages)) {
      for (const file of readdirSync(join(messages, locale))) {
        if (!file.startsWith('Marketing')) continue;
        const text = readFileSync(join(messages, locale, file), 'utf8');
        for (const price of prices) {
          expect(text, `${locale}/${file} carries ${price}`).not.toMatch(
            new RegExp(`(?<![\\d{])${price}(?![\\d}])`),
          );
        }
      }
    }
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
