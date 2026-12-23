'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { useGrammarExamples, useSetGrammarExamples } from '../api/use-exercise-links';
import { useAtomsOfRules } from '../api/use-exercise-targets';
import { useGrammarCatalog } from '../api/use-grammar-catalog';
import { catalogAtomsById } from '../lib/grammar-catalog';
import type { LevelGrammarRule } from '../lib/level-grammar-rules';
import { EditorCard } from './editor-card';
import { GrammarCatalogPicker } from './grammar-catalog-picker';

/** The service refuses a fourth: in a B1 text the full list would say nothing (Р14). */
const MAX_EXAMPLES = 3;

/**
 * «Grammar in this text» — what the text stands beside its rule to show. Optional, and
 * nobody's knowledge: reading an example proves nothing.
 */
export function TextGrammarCard({
  lessonId,
  rules,
  language,
  level,
}: {
  lessonId: string;
  /** The rules of this Leksjon, whose atoms are offered first. */
  rules: LevelGrammarRule[];
  language: string;
  level?: string;
}) {
  const t = useTranslations('Authoring.textGrammar');
  const [picking, setPicking] = useState(false);

  const examples = useGrammarExamples(lessonId);
  const save = useSetGrammarExamples(lessonId);
  const catalog = useGrammarCatalog(language);
  const catalogById = catalogAtomsById(catalog.data);
  const { atoms } = useAtomsOfRules(rules.map((rule) => rule.id));

  const chosen = examples.data ?? [];
  const taken = new Set(chosen.flatMap((e) => [e.atomId, e.catalogAtomId ?? e.atomId]));
  const free = atoms.filter(
    (atom) => !taken.has(atom.id) && !(atom.catalogAtomId && taken.has(atom.catalogAtomId)),
  );
  // What a rule of the Leksjon already offers is not offered a second time.
  const offered = new Set([...taken, ...atoms.flatMap((atom) => atom.catalogAtomId ?? [])]);

  const write = (atomIds: string[]) =>
    save.mutate(atomIds, { onError: () => toast.error(t('saveFailed')) });
  const add = (atomId: string) => {
    setPicking(false);
    // A removed atom cannot be saved back, so it does not travel with the list.
    write([...chosen.filter((e) => !e.broken).map((e) => e.atomId), atomId]);
  };

  return (
    <EditorCard
      title={t('title')}
      right={
        <span className="text-xs text-muted-foreground">
          {t('count', { count: chosen.length, max: MAX_EXAMPLES })}
        </span>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">{t('lede')}</p>

      {examples.isError ? (
        <p className="rounded-md border border-border px-3 py-2 text-xs text-error" role="status">
          {t('loadFailed')}
        </p>
      ) : (
        <div className="flex flex-col items-start gap-2">
          {chosen.length > 0 ? (
            <ul className="flex w-full flex-col gap-2">
              {chosen.map((example) => {
                const title = example.title ?? t('removedAtom');
                return (
                  <li
                    key={example.atomId}
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3"
                  >
                    <span className="min-w-40 flex-1">
                      <span className={example.broken ? 'text-sm text-error' : 'text-sm font-medium'}>
                        {title}
                      </span>
                      {example.places.length > 0 ? (
                        <span className="block text-xs text-muted-foreground">
                          {t('places', {
                            list: example.places.map((place) => `«${place.text}»`).join(', '),
                          })}
                        </span>
                      ) : null}
                    </span>
                    {example.level ? (
                      <span className="text-xs text-muted-foreground">{example.level}</span>
                    ) : null}
                    <button
                      type="button"
                      aria-label={t('remove', { title })}
                      title={t('remove', { title })}
                      disabled={save.isPending}
                      onClick={() =>
                        write(
                          chosen
                            .filter((e) => e.atomId !== example.atomId && !e.broken)
                            .map((e) => e.atomId),
                        )
                      }
                      className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-[var(--ssz-bg-subtle)]"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {chosen.length < MAX_EXAMPLES ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={picking}
              disabled={save.isPending || examples.isLoading}
              onClick={() => setPicking((open) => !open)}
            >
              <Plus className="mr-1.5 size-3.5" aria-hidden />
              {t('add')}
            </Button>
          ) : null}

          {picking && chosen.length < MAX_EXAMPLES ? (
            free.length === 0 && catalogById.size === 0 ? (
              <p className="text-xs text-muted-foreground">{t('nothingToAdd')}</p>
            ) : (
              <div className="w-full">
                <GrammarCatalogPicker
                  catalog={catalog.data}
                  materialLevel={level}
                  excluded={offered}
                  leading={{
                    heading: t('ruleAtoms'),
                    atoms: free.map((atom) => ({
                      id: atom.id,
                      title: atom.title,
                      level: atom.catalogAtomId
                        ? catalogById.get(atom.catalogAtomId)?.level
                        : undefined,
                    })),
                  }}
                  onPickLeading={add}
                  onPick={(picked) => add(picked.atomId)}
                />
              </div>
            )
          ) : null}
        </div>
      )}
    </EditorCard>
  );
}
