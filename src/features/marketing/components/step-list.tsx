import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Numbered steps, each with an optional screen (spec 20 §3.2; messaging §9 «Three steps»). Side by
 * side on a desktop, one under another on a phone; the number is the list's own, so a screen reader
 * says «1 of 3» without help.
 */
export function StepList({
  steps,
}: {
  steps: readonly { title: string; body: string; shot?: ReactNode }[];
}) {
  if (steps.length === 0) return null;
  return (
    <ol
      className={cn(
        'grid gap-10',
        steps.length === 2 && 'md:grid-cols-2',
        steps.length >= 3 && 'md:grid-cols-3',
        steps.length >= 4 && 'lg:grid-cols-4',
      )}
    >
      {steps.map((step, index) => (
        <li key={step.title} className="flex flex-col gap-3">
          <span
            aria-hidden
            className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white"
          >
            {index + 1}
          </span>
          <h3 className="text-lg font-semibold text-(--ssz-text-primary)">{step.title}</h3>
          <p className="text-sm leading-relaxed text-(--ssz-text-secondary)">{step.body}</p>
          {step.shot ? <div className="mt-3">{step.shot}</div> : null}
        </li>
      ))}
    </ol>
  );
}
