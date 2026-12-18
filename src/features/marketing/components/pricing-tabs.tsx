'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';

import { PRICING_AUDIENCES, type BillingPeriod, type PlanAudience } from '../pricing';

export type PricingPanel = {
  /** The plan cards, billed monthly. */
  cards: ReactNode;
  /** The same cards billed yearly; the month / year switch shows only on a panel that has them. */
  yearlyCards?: ReactNode;
  /** The comparison table and the notes under it. */
  details: ReactNode;
};

export type PricingTabsLabels = {
  tablist: string;
  tabs: Record<PlanAudience, string>;
  billing: string;
  month: string;
  year: string;
};

/** The query parameter that keeps the tab in the address (spec 20 §4.6). */
const PARAM = 'for';

/**
 * The tabs of `/pricing` (spec 20 §4.6): learner · tutor · school, the tab kept in the address as
 * `?for=`, and the month / year switch on the learner's tab. The panels arrive rendered by the
 * server — every one stays in the page, the inactive ones `hidden` — so this holds only which tab
 * and which period are shown. The address is rewritten in place (no new history entry, no server
 * round trip); the learner's tab, being the default, drops the parameter.
 */
export function PricingTabs({
  initial,
  labels,
  panels,
}: {
  initial: PlanAudience;
  labels: PricingTabsLabels;
  panels: Record<PlanAudience, PricingPanel>;
}) {
  const [active, setActive] = useState<PlanAudience>(initial);
  const [billing, setBilling] = useState<BillingPeriod>('month');
  const tabRefs = useRef<Partial<Record<PlanAudience, HTMLButtonElement | null>>>({});
  const baseId = useId();
  const tabId = (audience: PlanAudience) => `${baseId}-tab-${audience}`;
  const panelId = (audience: PlanAudience) => `${baseId}-panel-${audience}`;

  function select(audience: PlanAudience) {
    setActive(audience);
    const url = new URL(window.location.href);
    if (audience === PRICING_AUDIENCES[0]) url.searchParams.delete(PARAM);
    else url.searchParams.set(PARAM, audience);
    window.history.replaceState(window.history.state, '', url);
  }

  // WAI-ARIA tabs with automatic activation: arrows move and select, Home / End jump.
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = PRICING_AUDIENCES.indexOf(active);
    const last = PRICING_AUDIENCES.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    const audience = next === null ? undefined : PRICING_AUDIENCES[next];
    if (audience === undefined) return;
    event.preventDefault();
    select(audience);
    tabRefs.current[audience]?.focus();
  }

  return (
    <div>
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label={labels.tablist}
          className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1"
        >
          {PRICING_AUDIENCES.map((audience) => {
            const selected = audience === active;
            return (
              <button
                key={audience}
                ref={(node) => {
                  tabRefs.current[audience] = node;
                }}
                type="button"
                role="tab"
                id={tabId(audience)}
                aria-selected={selected}
                aria-controls={panelId(audience)}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(audience)}
                onKeyDown={onKeyDown}
                className={cn(
                  'min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors md:px-6',
                  'focus-visible:outline-none focus-visible:shadow-focus-primary',
                  selected
                    ? 'bg-primary text-white'
                    : 'text-(--ssz-text-secondary) hover:text-(--ssz-text-primary)',
                )}
              >
                {labels.tabs[audience]}
              </button>
            );
          })}
        </div>
      </div>

      {PRICING_AUDIENCES.map((audience) => {
        const panel = panels[audience];
        const yearly = panel.yearlyCards !== undefined;
        return (
          <div
            key={audience}
            role="tabpanel"
            id={panelId(audience)}
            aria-labelledby={tabId(audience)}
            hidden={audience !== active}
            className="mt-10"
          >
            {yearly ? (
              <div className="mb-8 flex justify-center">
                <Segmented<BillingPeriod>
                  aria-label={labels.billing}
                  value={billing}
                  onValueChange={setBilling}
                  options={[
                    { value: 'month', label: labels.month },
                    { value: 'year', label: labels.year },
                  ]}
                />
              </div>
            ) : null}
            <div hidden={yearly && billing === 'year'}>{panel.cards}</div>
            {yearly ? <div hidden={billing === 'month'}>{panel.yearlyCards}</div> : null}
            <div className="mt-12">{panel.details}</div>
          </div>
        );
      })}
    </div>
  );
}
