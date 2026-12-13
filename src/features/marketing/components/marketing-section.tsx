import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * One band of a site page. Bands alternate plain and tinted surfaces instead of dividers (brief
 * «Layout rules»); the heading and lead are centred, the text column stays narrow, the content may
 * run wider.
 */
export function MarketingSection({
  id,
  tone = 'plain',
  heading,
  lead,
  width = 'wide',
  children,
  className,
}: {
  id?: string;
  tone?: 'plain' | 'tinted';
  heading?: string;
  lead?: string;
  /** `text` — one reading column; `wide` — rows of cards, screens, tables. */
  width?: 'text' | 'wide';
  children?: ReactNode;
  className?: string;
}) {
  const headingId = id && heading ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn('px-4 py-16 md:py-24', tone === 'tinted' && 'bg-subtle', className)}
    >
      <div className={cn('mx-auto', width === 'text' ? 'max-w-3xl' : 'max-w-screen-xl')}>
        {heading ? (
          <div className="mx-auto mb-10 max-w-2xl text-center md:mb-14">
            <h2
              id={headingId}
              className="text-2xl font-bold tracking-tight text-(--ssz-text-primary) md:text-3xl"
            >
              {heading}
            </h2>
            {lead ? (
              <p className="mt-4 text-base text-(--ssz-text-secondary) md:text-lg">{lead}</p>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}
