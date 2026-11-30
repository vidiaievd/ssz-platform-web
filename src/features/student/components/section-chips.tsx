/** Four fixed section chips shown on every syllabus module row. */
import { BookOpen, AlignLeft, PenLine, Target } from 'lucide-react';
import { useTranslations } from 'next-intl';

const SECTIONS = [
  { key: 'read',     Icon: BookOpen },
  { key: 'vocab',    Icon: AlignLeft },
  { key: 'grammar',  Icon: PenLine },
  { key: 'practice', Icon: Target },
] as const;

export function SectionChips({ dim = false }: { dim?: boolean }) {
  const t = useTranslations('Catalog.sections');
  return (
    <div
      style={{
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
        marginTop: 8,
        opacity: dim ? 0.5 : 1,
      }}
    >
      {SECTIONS.map(({ key, Icon }) => (
        <span
          key={key}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 11.5,
            fontWeight: 600,
            color: 'var(--ssz-text-secondary)',
            background: 'var(--ssz-bg-subtle)',
            padding: '4px 9px',
            borderRadius: 7,
          }}
        >
          <Icon size={12} color="var(--ssz-text-muted)" aria-hidden="true" />
          {t(key)}
        </span>
      ))}
    </div>
  );
}
