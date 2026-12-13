import { useFormatter, useTranslations } from 'next-intl';

import {
  CURRENCY,
  planPrice,
  yearlyFreeMonths,
  type BillingPeriod,
  type MarketingPlan,
  type MarketingPlanId,
} from '../pricing';

/**
 * The words around a plan's numbers, shared by `PlanCard` and `PlanTable`: its name, its price
 * line and the line under it. Numbers come from `pricing.ts` only (spec 20 §3.4).
 */
export function usePlanLabels() {
  const t = useTranslations('Marketing.plans');
  const format = useFormatter();

  // Explicit keys, never template strings (spec 20 §6).
  const names: Record<MarketingPlanId, string> = {
    free: t('names.free'),
    plus: t('names.plus'),
    exam: t('names.exam'),
    start: t('names.start'),
    tutor: t('names.tutor'),
    school: t('names.school'),
    largeSchool: t('names.largeSchool'),
  };

  const money = (amount: number) =>
    format.number(amount, {
      style: 'currency',
      currency: CURRENCY,
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
    });

  /**
   * `{ amount, period, yearly }` — «149 kr» + «a month» + «or 1 490 kr a year»; `period` empty for
   * free and by agreement. Billed yearly: «1 490 kr» + «a year» + «≈ 124 kr a month, 2 months
   * free». A plan without a yearly price keeps its monthly line either way.
   */
  function price(
    plan: MarketingPlan,
    billing: BillingPeriod = 'month',
  ): { amount: string; period: string; yearly: string | null } {
    const p = planPrice(plan);
    if (p.kind === 'free') return { amount: t('free'), period: '', yearly: null };
    if (p.kind === 'agreement') return { amount: t('byAgreement'), period: '', yearly: null };
    if (billing === 'year' && p.year) {
      return {
        amount: money(p.year),
        period: t('perYearOnly'),
        yearly: t('yearMonthly', {
          price: money(Math.round(p.year / 12)),
          months: yearlyFreeMonths(plan),
        }),
      };
    }
    return {
      amount: money(p.month),
      period: t('perMonth'),
      yearly: p.year ? t('perYear', { price: money(p.year) }) : null,
    };
  }

  /** VAT and early-access lines under the price. */
  function terms(plan: MarketingPlan): string[] {
    const lines: string[] = [];
    if (plan.price && plan.price.month > 0) {
      lines.push(plan.vat === 'included' ? t('vatIncluded') : t('vatExcluded'));
    }
    if (plan.status === 'earlyAccess' && plan.price && plan.price.month > 0) {
      lines.push(t('priceAfterEarlyAccess'));
    }
    return lines;
  }

  /** Numbers of the plan that are facts, not features: seats, hours of audio. */
  function facts(plan: MarketingPlan): string[] {
    const lines: string[] = [];
    if (typeof plan.studentSeats === 'number') {
      lines.push(t('seats', { count: plan.studentSeats }));
    } else if (plan.studentSeats) {
      lines.push(t('seatsFrom', { count: plan.studentSeats.from }));
    }
    if (plan.soundHoursPerMonth) {
      lines.push(t('soundHours', { hours: plan.soundHoursPerMonth }));
    }
    return lines;
  }

  /** The badge of the plan's stage, or `null` for a plan one can have now as it is. */
  function stage(plan: MarketingPlan): string | null {
    if (plan.status === 'earlyAccess') return t('earlyAccess');
    if (plan.status === 'afterLaunch') return t('afterLaunch');
    return null;
  }

  return { names, price, terms, facts, stage };
}
