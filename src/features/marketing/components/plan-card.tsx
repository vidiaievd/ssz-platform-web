import { Check } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import type { MarketingAction } from '../actions';
import { MARKETING_FLAGS, type MarketingFlag } from '../flags';
import { isPlanShown, PLANS, type BillingPeriod, type MarketingPlanId } from '../pricing';
import { ActionButtons } from './action-buttons';
import { usePlanLabels } from './plan-labels';

/**
 * One plan (spec 20 §3.2): name, price, the facts from `pricing.ts` (seats, hours of audio), what it
 * includes, and one button. A plan announced for later is drawn only while its flag is on.
 */
export function PlanCard({
  plan: planId,
  summary,
  features,
  action,
  highlighted = false,
  billing = 'month',
  idScope,
  flags = MARKETING_FLAGS,
}: {
  plan: MarketingPlanId;
  summary?: string;
  /** What the plan includes, in the page's words. */
  features: readonly string[];
  /** Already resolved for the viewer. */
  action?: MarketingAction;
  /** The plan the page recommends: a stronger border. One per row. */
  highlighted?: boolean;
  /** Which price a plan with a yearly one shows (the learner's month / year switch, spec 20 §4.6). */
  billing?: BillingPeriod;
  /**
   * Keeps the heading id unique when one plan is drawn more than once on a page («Start» on two
   * pricing tabs, «Plus» by month and by year).
   */
  idScope?: string;
  flags?: Record<MarketingFlag, boolean>;
}) {
  const labels = usePlanLabels();
  const plan = PLANS[planId];
  if (!isPlanShown(plan, flags)) return null;

  const price = labels.price(plan, billing);
  const stage = labels.stage(plan);
  const facts = labels.facts(plan);
  const terms = labels.terms(plan);
  const headingId = idScope ? `plan-${idScope}-${planId}` : `plan-${planId}`;

  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        'flex h-full flex-col rounded-2xl border bg-surface p-6 shadow-(--ssz-shadow-sm) md:p-7',
        highlighted ? 'border-2 border-primary' : 'border-border',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="text-lg font-bold text-(--ssz-text-primary)">
          {labels.names[planId]}
        </h3>
        {stage ? (
          <Badge variant={plan.status === 'earlyAccess' ? 'warning' : 'muted'}>{stage}</Badge>
        ) : null}
      </div>
      {summary ? <p className="mt-2 text-sm text-(--ssz-text-secondary)">{summary}</p> : null}

      <p className="mt-5 flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-3xl font-bold tracking-tight text-(--ssz-text-primary)">
          {price.amount}
        </span>
        {price.period ? (
          <span className="text-sm text-(--ssz-text-secondary)">{price.period}</span>
        ) : null}
      </p>
      {price.yearly ? (
        <p className="mt-1 text-sm text-(--ssz-text-secondary)">{price.yearly}</p>
      ) : null}
      {terms.length > 0 ? (
        <p className="mt-1 text-xs text-(--ssz-text-muted)">{terms.join(' · ')}</p>
      ) : null}

      {facts.length + features.length > 0 ? (
        <ul className="mt-6 flex flex-1 flex-col gap-2.5 text-sm text-(--ssz-text-secondary)">
          {[...facts, ...features].map((line) => (
            <li key={line} className="flex gap-2">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex-1" />
      )}

      {action ? (
        <div className="mt-7">
          <ActionButtons actions={[action]} align="start" />
        </div>
      ) : null}
    </article>
  );
}
