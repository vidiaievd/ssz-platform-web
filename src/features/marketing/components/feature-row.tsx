import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

import { Link } from '@/lib/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * A claim, its explanation and the screen that proves it (spec 20 §3.2). Rows alternate the side
 * of the screen (`reverse` on every second one); on a phone the screen always comes after the text.
 */
export function FeatureRow({
  claim,
  body,
  shot,
  reverse = false,
  link,
  headingLevel = 'h2',
}: {
  claim: string;
  body: ReactNode;
  /** A `ProductShot`; a row without one is text only. */
  shot?: ReactNode;
  reverse?: boolean;
  link?: { label: string; href: string };
  /** `h3` when the rows sit under a section heading. */
  headingLevel?: 'h2' | 'h3';
}) {
  const Heading = headingLevel;
  return (
    <div className={cn('grid items-center gap-8 md:gap-12', shot && 'lg:grid-cols-2')}>
      <div className={cn('max-w-xl', reverse && shot && 'lg:order-2 lg:justify-self-end')}>
        <Heading className="text-xl font-bold tracking-tight text-(--ssz-text-primary) md:text-2xl">
          {claim}
        </Heading>
        <div className="mt-3 text-base leading-relaxed text-(--ssz-text-secondary)">{body}</div>
        {link ? (
          <Link
            href={link.href}
            className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:shadow-focus-primary"
          >
            {link.label}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        ) : null}
      </div>
      {shot ? <div className={cn(reverse && 'lg:order-1')}>{shot}</div> : null}
    </div>
  );
}
