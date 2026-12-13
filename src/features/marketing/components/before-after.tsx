import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';

/**
 * Pairs «how it was → how it is» (spec 20 §3.2), e.g. a tutor's chat and spreadsheet against the
 * workspace. Each pair is one card; both halves are labelled for a screen reader as well as by
 * colour and position.
 */
export function BeforeAfter({ pairs }: { pairs: readonly { before: string; after: string }[] }) {
  const t = useTranslations('Marketing.blocks');
  if (pairs.length === 0) return null;
  return (
    <ul className="mx-auto grid max-w-4xl gap-4">
      {pairs.map((pair) => (
        <li
          key={pair.after}
          className="grid items-center gap-3 rounded-2xl border border-border bg-surface p-5 shadow-(--ssz-shadow-sm) md:grid-cols-[1fr_auto_1fr] md:gap-6"
        >
          <p className="text-sm text-(--ssz-text-muted)">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider">
              {t('before')}
            </span>
            {pair.before}
          </p>
          <ArrowRight aria-hidden className="hidden size-5 text-primary md:block" />
          <p className="text-sm font-medium text-(--ssz-text-primary)">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-primary">
              {t('after')}
            </span>
            {pair.after}
          </p>
        </li>
      ))}
    </ul>
  );
}
