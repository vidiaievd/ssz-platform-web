'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';

import { Input } from '@/components/ui/input';
import type { GrammarCatalog, GrammarCatalogAtom } from '@/features/content/types';

import { stepsAbove } from '../lib/grammar-catalog';

export interface PickerAtom {
  id: string;
  title: string;
  level?: string;
}

interface GrammarCatalogPickerProps {
  catalog: GrammarCatalog | undefined;
  isError?: boolean;
  /** The level of the material: atoms above it are shown only on request. */
  materialLevel?: string;
  /** Catalogue atoms not to offer again. */
  excluded: ReadonlySet<string>;
  /** Offered first, under their own heading — the atoms of this exercise's rules. */
  leading?: { heading: string; atoms: PickerAtom[] };
  disabled?: boolean;
  onPickLeading?: (atomId: string) => void;
  onPick: (atom: GrammarCatalogAtom) => void;
}

/**
 * The atom list an author picks from (plan 101, step 21): the catalogue by topic, with a search
 * and the level on every atom. A level is advice — the atoms above the material's are folded
 * away, never forbidden.
 */
export function GrammarCatalogPicker({
  catalog,
  isError = false,
  materialLevel,
  excluded,
  leading,
  disabled,
  onPickLeading,
  onPick,
}: GrammarCatalogPickerProps) {
  const t = useTranslations('Authoring.catalog');
  const [query, setQuery] = useState('');
  const [showAbove, setShowAbove] = useState(false);

  const needle = query.trim().toLocaleLowerCase();
  const matches = (...texts: string[]) =>
    needle === '' || texts.some((text) => text.toLocaleLowerCase().includes(needle));

  const first = (leading?.atoms ?? []).filter((atom) => matches(atom.title));

  const found = (catalog?.topics ?? []).map((topic) => ({
    ...topic,
    atoms: topic.atoms.filter(
      (atom) =>
        !excluded.has(atom.atomId) && matches(atom.title, atom.summary, topic.title, atom.atomId),
    ),
  }));
  const isAbove = (atom: GrammarCatalogAtom) => stepsAbove(atom.level, materialLevel) > 0;
  const hidden = found.some((topic) => topic.atoms.some(isAbove));
  const topics = found
    .map((topic) => ({
      ...topic,
      atoms: showAbove ? topic.atoms : topic.atoms.filter((atom) => !isAbove(atom)),
    }))
    .filter((topic) => topic.atoms.length > 0);

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-2">
      <Input
        value={query}
        aria-label={t('search')}
        placeholder={t('search')}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
        {leading && first.length > 0 ? (
          <>
            <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {leading.heading}
            </span>
            {first.map((atom) => (
              <AtomRow
                key={atom.id}
                title={atom.title}
                level={atom.level}
                disabled={disabled}
                onClick={() => onPickLeading?.(atom.id)}
              />
            ))}
          </>
        ) : null}

        {isError ? (
          <p className="px-1 py-1 text-xs text-error" role="status">
            {t('loadFailed')}
          </p>
        ) : null}

        {topics.length > 0 ? (
          <span className="px-1 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('heading')}
          </span>
        ) : null}
        {topics.map((topic) => (
          // Keyed by the search as well: a match opens its topic, clearing it closes them.
          <details key={`${topic.topicId}:${needle !== ''}`} open={needle !== ''} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-1 py-1 text-sm hover:bg-[var(--ssz-bg-subtle)]">
              <ChevronRight className="size-3.5 group-open:rotate-90" aria-hidden />
              {topic.title}
            </summary>
            <div className="flex flex-col pl-4">
              {topic.atoms.map((atom) => (
                <AtomRow
                  key={atom.atomId}
                  title={atom.title}
                  level={atom.level}
                  summary={atom.summary}
                  disabled={disabled}
                  onClick={() => onPick(atom)}
                />
              ))}
            </div>
          </details>
        ))}

        {first.length === 0 && topics.length === 0 && !isError ? (
          <p className="px-1 py-1 text-xs text-muted-foreground">
            {materialLevel && hidden
              ? t('onlyAbove', { level: materialLevel.toUpperCase() })
              : t('nothing')}
          </p>
        ) : null}
      </div>

      {materialLevel && hidden ? (
        <button
          type="button"
          className="self-start px-1 text-xs text-muted-foreground underline decoration-dotted underline-offset-2"
          onClick={() => setShowAbove((value) => !value)}
        >
          {showAbove
            ? t('hideAbove', { level: materialLevel.toUpperCase() })
            : t('showAbove', { level: materialLevel.toUpperCase() })}
        </button>
      ) : null}
    </div>
  );
}

function AtomRow({
  title,
  level,
  summary,
  disabled,
  onClick,
}: {
  title: string;
  level?: string;
  summary?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex items-start justify-between gap-2 rounded-md px-1 py-1 text-left hover:bg-[var(--ssz-bg-subtle)] disabled:opacity-40"
    >
      <span>
        <span className="block text-sm">{title}</span>
        {summary ? <span className="block text-xs text-muted-foreground">{summary}</span> : null}
      </span>
      {level ? <span className="shrink-0 text-[11px] text-muted-foreground">{level}</span> : null}
    </button>
  );
}
