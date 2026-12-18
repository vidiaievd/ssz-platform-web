import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import type { MarketingAction } from '../actions';
import { ActionButtons } from './action-buttons';

/**
 * The first screen of a page (spec 20 §3.2): headline, subline, one or two buttons, a short line
 * under the main button, and a product screen. Without a screen the text is centred; with one the
 * screen sits beside the text on a desktop and below it on a phone. On a 360 × 640 phone the
 * headline and the button fit without scrolling (spec 20 §6).
 */
export function PageHero({
  headline,
  subline,
  actions,
  note,
  shot,
}: {
  headline: string;
  subline?: string;
  /** Already resolved for the viewer (`actionsForViewer`). */
  actions: readonly MarketingAction[];
  /** E.g. «The first lessons of every course are free. No card.» */
  note?: string;
  /** A `ProductShot` (with `priority`). */
  shot?: ReactNode;
}) {
  const centred = !shot;
  return (
    <section className="px-4 pb-16 pt-10 md:pb-24 md:pt-20">
      <div
        className={cn(
          'mx-auto',
          centred
            ? 'max-w-3xl text-center'
            : 'grid max-w-screen-xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]',
        )}
      >
        <div className={cn(!centred && 'max-w-2xl')}>
          <h1 className="text-3xl font-bold tracking-tight text-balance text-(--ssz-text-primary) sm:text-4xl lg:text-5xl">
            {headline}
          </h1>
          {subline ? (
            <p
              className={cn(
                'mt-4 max-w-2xl text-base text-(--ssz-text-secondary) md:mt-5 md:text-lg',
                centred && 'mx-auto',
              )}
            >
              {subline}
            </p>
          ) : null}
          <div className="mt-6 md:mt-8">
            <ActionButtons actions={actions} align={centred ? 'center' : 'start'} />
            {note ? <p className="mt-3 text-sm text-(--ssz-text-muted)">{note}</p> : null}
          </div>
        </div>
        {shot ? <div>{shot}</div> : null}
      </div>
    </section>
  );
}
