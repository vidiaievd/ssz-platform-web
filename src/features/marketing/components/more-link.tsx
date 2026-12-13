import { ArrowRight } from 'lucide-react';

import { Link } from '@/lib/i18n/navigation';

/** «All courses», «All plans», «For tutors» — a quiet link under a band's content, centred. */
export function MoreLink({ href, label }: { href: string; label: string }) {
  return (
    <div className="mt-8 text-center">
      <Link
        href={href}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:shadow-focus-primary"
      >
        {label}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}
