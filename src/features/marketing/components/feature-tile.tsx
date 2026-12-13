import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';

import { Link } from '@/lib/i18n/navigation';

/**
 * One capability in a grid of tiles (spec 20 §4.2 «Ученику» / «Преподавателю», §4.5 «Что
 * повторяется»): an icon, a name, a line of what it does. A tile with its own page carries a link
 * and the whole tile is its target (a stretched link, as `AudienceCard`); a tile about something not
 * built yet carries `soon` — the «coming» mark the site shows instead of a promise (spec 20 §3.1).
 */
export function FeatureTile({
  title,
  body,
  icon: Icon,
  link,
  soon,
  headingLevel = 'h3',
}: {
  title: string;
  body: string;
  icon?: LucideIcon;
  link?: { label: string; href: string };
  /** The «coming» label, already translated; absent — the thing is built. */
  soon?: string;
  headingLevel?: 'h2' | 'h3';
}) {
  const Heading = headingLevel;
  return (
    <article
      className={
        link
          ? 'relative flex h-full flex-col rounded-2xl border border-border bg-surface p-6 shadow-(--ssz-shadow-sm) transition-shadow focus-within:shadow-focus-primary hover:shadow-(--ssz-shadow-md)'
          : 'flex h-full flex-col rounded-2xl border border-border bg-surface p-6 shadow-(--ssz-shadow-sm)'
      }
    >
      {Icon || soon ? (
        <div className={`mb-4 flex items-start gap-3 ${Icon ? 'justify-between' : 'justify-end'}`}>
          {Icon ? (
            <span
              aria-hidden
              className="flex size-11 items-center justify-center rounded-xl text-primary"
              style={{ background: 'oklch(var(--ssz-primary-ch) / 0.12)' }}
            >
              <Icon className="size-5" />
            </span>
          ) : null}
          {soon ? (
            <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold text-(--ssz-text-secondary)">
              {soon}
            </span>
          ) : null}
        </div>
      ) : null}
      <Heading className="text-lg font-bold text-(--ssz-text-primary)">{title}</Heading>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-(--ssz-text-secondary)">{body}</p>
      {link ? (
        <Link
          href={link.href}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
        >
          {link.label}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      ) : null}
    </article>
  );
}

/** Tiles in a grid: two columns on a tablet, three on a desktop (or two for a set of four). */
export function FeatureTileGrid({
  children,
  columns = 3,
}: {
  children: ReactNode;
  columns?: 2 | 3 | 4;
}) {
  const desktop =
    columns === 2 ? 'lg:grid-cols-2' : columns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3';
  return <div className={`grid gap-5 sm:grid-cols-2 ${desktop}`}>{children}</div>;
}
