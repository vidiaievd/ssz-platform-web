import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';

import { Link } from '@/lib/i18n/navigation';

/**
 * «Who it is for» with a link to that audience's page (spec 20 §3.2). The whole card is the link's
 * target (a stretched link), the visible link text names where it goes.
 */
export function AudienceCard({
  title,
  body,
  href,
  linkLabel,
  icon: Icon,
}: {
  title: string;
  body: string;
  href: string;
  linkLabel: string;
  icon?: LucideIcon;
}) {
  return (
    <article className="relative flex h-full flex-col rounded-2xl border border-border bg-surface p-6 shadow-(--ssz-shadow-sm) transition-shadow focus-within:shadow-focus-primary hover:shadow-(--ssz-shadow-md) md:p-8">
      {Icon ? (
        <span
          aria-hidden
          className="mb-4 flex size-11 items-center justify-center rounded-xl text-primary"
          style={{ background: 'oklch(var(--ssz-primary-ch) / 0.12)' }}
        >
          <Icon className="size-5" />
        </span>
      ) : null}
      <h3 className="text-lg font-bold text-(--ssz-text-primary)">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-(--ssz-text-secondary)">{body}</p>
      <Link
        href={href}
        className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
      >
        {linkLabel}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </article>
  );
}
