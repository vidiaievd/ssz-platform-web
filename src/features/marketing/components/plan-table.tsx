import { useTranslations } from 'next-intl';
import { Check, Minus } from 'lucide-react';

import { MARKETING_FLAGS, type MarketingFlag } from '../flags';
import { isPlanShown, PLANS, type MarketingPlanId } from '../pricing';
import { usePlanLabels } from './plan-labels';

/** A cell: included, not included, or the plan's own words («1 a week», «up to 3 a day»). */
export type PlanTableValue = boolean | string;

/**
 * Plans side by side (spec 20 §3.2): a real table with a caption, column headers with name and
 * price, row headers with the feature. On a phone it scrolls sideways with the feature column held
 * in place. Plans hidden by their flag drop out of every row.
 */
export function PlanTable({
  caption,
  plans,
  rows,
  flags = MARKETING_FLAGS,
}: {
  caption: string;
  plans: readonly MarketingPlanId[];
  rows: readonly { feature: string; values: Partial<Record<MarketingPlanId, PlanTableValue>> }[];
  flags?: Record<MarketingFlag, boolean>;
}) {
  const t = useTranslations('Marketing.blocks');
  const labels = usePlanLabels();
  const shown = plans.filter((id) => isPlanShown(PLANS[id], flags));
  if (shown.length === 0 || rows.length === 0) return null;

  return (
    // The scrolling region is focusable so a keyboard can scroll it (axe «scrollable-region-focusable»).
    // `relative` makes it the containing block of the cells' `sr-only` words: absolutely positioned,
    // they would otherwise escape its clipping and widen the whole page on a phone.
    <div
      tabIndex={0}
      role="region"
      aria-label={caption}
      className="relative overflow-x-auto rounded-2xl border border-border bg-surface focus-visible:outline-none focus-visible:shadow-focus-primary"
    >
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            <td className="sticky left-0 bg-surface p-4" />
            {shown.map((id) => {
              const price = labels.price(PLANS[id]);
              return (
                <th key={id} scope="col" className="p-4 align-bottom font-normal">
                  <span className="block font-bold text-(--ssz-text-primary)">
                    {labels.names[id]}
                  </span>
                  <span className="block text-(--ssz-text-secondary)">
                    {price.amount}
                    {price.period ? ` ${price.period}` : ''}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.feature} className="border-b border-border last:border-b-0">
              <th
                scope="row"
                className="sticky left-0 bg-surface p-4 font-medium text-(--ssz-text-primary)"
              >
                {row.feature}
              </th>
              {shown.map((id) => {
                const value = row.values[id] ?? false;
                return (
                  <td key={id} className="p-4 text-(--ssz-text-secondary)">
                    {value === true ? (
                      <>
                        <Check aria-hidden className="size-4 text-primary" />
                        <span className="sr-only">{t('included')}</span>
                      </>
                    ) : value === false ? (
                      <>
                        <Minus aria-hidden className="size-4 text-(--ssz-text-muted)" />
                        <span className="sr-only">{t('notIncluded')}</span>
                      </>
                    ) : (
                      value
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
