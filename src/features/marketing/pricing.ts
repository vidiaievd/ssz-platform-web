import type { MarketingFlag } from './flags';

/**
 * Plans and prices the public site shows (spec 20 §3.4; plan 93 §4.2–4.3). The only place a price is
 * written: the pricing page, the plan cards on other pages and — once phase 3 of plan 91 builds it —
 * the payment page read this file. Translations carry the captions, never a number. When
 * subscription-service gets a public catalogue read, this file is replaced by it.
 *
 * Prices are in Norwegian kroner. Learner prices include VAT, school and tutor prices do not
 * (plan 93 §4.1 p. 8 — to confirm with the accountant).
 */

export type PlanAudience = 'student' | 'tutor' | 'school';

export type MarketingPlanId =
  | 'free'
  | 'plus'
  | 'exam'
  | 'start'
  | 'tutor'
  | 'school'
  | 'largeSchool';

export type MarketingPlan = {
  id: MarketingPlanId;
  /** subscription-service plan code; `null` = no catalogue plan behind it (by agreement, or not built). */
  planCode: string | null;
  /** Kroner per month / per year; `year: null` — no yearly price; `price: null` — «write to us». */
  price: { month: number; year: number | null } | null;
  vat: 'included' | 'excluded';
  /**
   * `available` — can be had now; `earlyAccess` — free now, the price is a guide (spec 20, L2);
   * `afterLaunch` — announced, shown only while its flag is on.
   */
  status: 'available' | 'earlyAccess' | 'afterLaunch';
  /** Students a workspace may enrol (absent on learner plans); `{ from }` for «by agreement». */
  studentSeats?: number | { from: number };
  /** Hours of audio assessed by sounds each month (plan 93, T2); learner plans only. */
  soundHoursPerMonth?: number;
  /** Shown only while this flag is on. */
  flag?: MarketingFlag;
};

/**
 * Until the cost per active learner is measured (plan 91, phase 3, step 2; Q2) every price here is
 * preliminary — plan 93, T1. The pricing page says so while this is `true`.
 */
export const PRICES_PRELIMINARY = true;

export const CURRENCY = 'NOK' as const;

export const PLANS: Record<MarketingPlanId, MarketingPlan> = {
  free: {
    id: 'free',
    planCode: 'free_individual',
    price: { month: 0, year: 0 },
    vat: 'included',
    status: 'available',
  },
  plus: {
    id: 'plus',
    planCode: 'student_plus',
    // Twelve months for the price of ten (plan 93 §4.1 p. 7).
    price: { month: 149, year: 1490 },
    vat: 'included',
    status: 'available',
    soundHoursPerMonth: 5,
  },
  exam: {
    id: 'exam',
    planCode: null,
    price: { month: 349, year: null },
    vat: 'included',
    status: 'afterLaunch',
    soundHoursPerMonth: 10,
    flag: 'examTrack',
  },
  start: {
    id: 'start',
    planCode: 'free_workspace',
    price: { month: 0, year: null },
    vat: 'excluded',
    status: 'available',
    studentSeats: 5,
  },
  tutor: {
    id: 'tutor',
    planCode: 'tutor_pro',
    price: { month: 249, year: null },
    vat: 'excluded',
    status: 'earlyAccess',
    studentSeats: 30,
  },
  school: {
    id: 'school',
    planCode: 'school',
    price: { month: 990, year: null },
    vat: 'excluded',
    status: 'earlyAccess',
    studentSeats: 100,
  },
  largeSchool: {
    id: 'largeSchool',
    planCode: null,
    price: null,
    vat: 'excluded',
    status: 'earlyAccess',
    studentSeats: { from: 100 },
  },
};

/** The tabs of `/pricing` (`?for=student|tutor|school`) and the cards each one shows, in order. */
export const PLANS_BY_AUDIENCE: Record<PlanAudience, readonly MarketingPlanId[]> = {
  student: ['free', 'plus', 'exam'],
  tutor: ['start', 'tutor'],
  school: ['start', 'school', 'largeSchool'],
};

/** The tabs of `/pricing`, in their order; the first is the default. */
export const PRICING_AUDIENCES: readonly PlanAudience[] = ['student', 'tutor', 'school'];

/** The tab a `?for=` value names; anything else (absent, unknown, repeated) is the learner's tab. */
export function parsePricingAudience(value: string | string[] | undefined): PlanAudience {
  return typeof value === 'string' && (PRICING_AUDIENCES as readonly string[]).includes(value)
    ? (value as PlanAudience)
    : 'student';
}

/** How a paid plan is billed. Only learner plans have a yearly price for now (spec 20 §4.6). */
export type BillingPeriod = 'month' | 'year';

/**
 * Months a yearly price gives free against twelve monthly ones — 2 for «twelve for the price of
 * ten» (plan 93 §4.1 p. 7); `0` when there is no yearly price or it saves nothing.
 */
export function yearlyFreeMonths(plan: MarketingPlan): number {
  if (!plan.price || plan.price.year === null || plan.price.month <= 0) return 0;
  return Math.max(0, Math.round(12 - plan.price.year / plan.price.month));
}

/** A plan the site may show now: not announced-only, or its flag is on. */
export function isPlanShown(plan: MarketingPlan, flags: Record<MarketingFlag, boolean>): boolean {
  return plan.flag === undefined || flags[plan.flag];
}

/** What a plan's price line says, before any wording: free, a price, or «by agreement». */
export type PlanPrice =
  | { kind: 'free' }
  | { kind: 'agreement' }
  | { kind: 'paid'; month: number; year: number | null };

export function planPrice(plan: MarketingPlan): PlanPrice {
  if (plan.price === null) return { kind: 'agreement' };
  if (plan.price.month === 0) return { kind: 'free' };
  return { kind: 'paid', month: plan.price.month, year: plan.price.year };
}
