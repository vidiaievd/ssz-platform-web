import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface PosChipProps {
  /** The server's part-of-speech code (`noun`, `verb` …). */
  pos: string;
  className?: string;
}

export function PosChip({ pos, className }: PosChipProps) {
  // The reader's word cards name the parts of speech already; an unknown code shows as is.
  const t = useTranslations('Learning.reader.vocab');
  const key = `pos.${pos}` as Parameters<typeof t>[0];
  const label = t.has(key) ? t(key) : pos;

  return (
    <Badge
      variant="muted"
      className={cn(
        'bg-[var(--ssz-bg-subtle)] text-[var(--ssz-text-secondary)] text-xs uppercase tracking-[var(--ssz-tracking-wide)] font-medium rounded-[var(--ssz-radius-full)]',
        className,
      )}
    >
      {label}
    </Badge>
  );
}
