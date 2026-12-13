import { MARKETING_FLAGS, type MarketingFlag } from '../flags';
import type { MarketingAction } from '../actions';
import { isPlanShown, PLANS, type BillingPeriod, type MarketingPlanId } from '../pricing';
import { PlanCard } from './plan-card';

/**
 * A row of plan cards (spec 20 §3.2): two cards sit centred in a narrower row, three or more fill
 * the width. Plans announced for later are left out before the row is laid out, so a hidden one
 * never leaves a hole.
 */
export function PlanCardRow({
  cards,
  billing = 'month',
  idScope,
  flags = MARKETING_FLAGS,
}: {
  /** Actions already resolved for the viewer. */
  cards: readonly {
    plan: MarketingPlanId;
    summary?: string;
    features: readonly string[];
    action?: MarketingAction;
    highlighted?: boolean;
  }[];
  billing?: BillingPeriod;
  /** Passed to each card; keeps heading ids unique when a plan is drawn twice on a page. */
  idScope?: string;
  flags?: Record<MarketingFlag, boolean>;
}) {
  const shown = cards.filter((card) => isPlanShown(PLANS[card.plan], flags));
  if (shown.length === 0) return null;
  return (
    <div
      className={
        shown.length >= 3
          ? 'grid gap-5 md:grid-cols-2 lg:grid-cols-3'
          : 'mx-auto grid max-w-3xl gap-5 md:grid-cols-2'
      }
    >
      {shown.map((card) => (
        <PlanCard
          key={card.plan}
          plan={card.plan}
          summary={card.summary}
          features={card.features}
          action={card.action}
          highlighted={card.highlighted}
          billing={billing}
          idScope={idScope}
          flags={flags}
        />
      ))}
    </div>
  );
}
