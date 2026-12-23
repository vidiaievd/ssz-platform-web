'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { Container } from '@/features/content/types';

import type { ExerciseHome } from '../lib/exercise-home';
import type { LevelExercise } from '../lib/level-grammar-rules';
import { EditorCard } from './editor-card';
import { NewExerciseButton } from './new-exercise-button';

export interface LinkedExercise {
  exerciseId: string;
  title?: string | null;
  templateCode?: string | null;
}

/**
 * The exercises written to one text or rule (plan 101, step 41): what is there, one more
 * from here, or an existing one of the Leksjon.
 */
export function MaterialExercisesCard({
  home,
  container,
  linked,
  levelExercises,
  courseExercises,
  loadFailed = false,
  unsaved,
  onLink,
  onUnlink,
  note,
}: {
  home: ExerciseHome;
  container: Container;
  linked: LinkedExercise[];
  levelExercises: LevelExercise[];
  courseExercises: LevelExercise[];
  loadFailed?: boolean;
  unsaved?: boolean;
  onLink: (exerciseId: string) => void;
  onUnlink: (exerciseId: string) => void;
  /** What to say under one row — the atoms it examines, on a rule. */
  note?: (exerciseId: string) => ReactNode;
}) {
  const t = useTranslations('Authoring.materialExercises');
  const tExercises = useTranslations('Authoring.exercises');
  const [picking, setPicking] = useState(false);

  const known = new Map(courseExercises.map((exercise) => [exercise.id, exercise]));
  const free = levelExercises.filter(
    (exercise) => !linked.some((entry) => entry.exerciseId === exercise.id),
  );
  const typeOf = (code: string | null | undefined) => {
    const key = `types.${code}` as 'types.multiple_choice';
    return code && tExercises.has(key) ? tExercises(key) : (code ?? '');
  };

  return (
    <EditorCard
      title={t(`title.${home.kind}`)}
      right={
        <NewExerciseButton
          home={home}
          container={container}
          label={t(`create.${home.kind}`)}
          unsaved={unsaved}
          variant="ghost"
        />
      }
    >
      {loadFailed ? (
        <p className="rounded-md border border-border px-3 py-2 text-xs text-error" role="status">
          {t('loadFailed')}
        </p>
      ) : linked.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
          {t('none')}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {linked.map((entry) => {
            const inCourse = known.get(entry.exerciseId);
            const type = typeOf(entry.templateCode ?? inCourse?.templateCode);
            // An exercise often has no title of its own; its type then names it.
            const named = entry.title || inCourse?.title;
            const title = named || (inCourse || type ? type : '') || t('elsewhere');
            const details = [named ? type : null, inCourse?.moduleTitle].filter(Boolean).join(' · ');
            return (
              <li
                key={entry.exerciseId}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3"
              >
                <span className="min-w-40 flex-1">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted-foreground">{details}</span>
                </span>
                {note?.(entry.exerciseId)}
                <button
                  type="button"
                  aria-label={t('detach', { title })}
                  title={t('detach', { title })}
                  onClick={() => onUnlink(entry.exerciseId)}
                  className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-[var(--ssz-bg-subtle)]"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {free.length > 0 ? (
        <div className="mt-2 flex flex-col items-start gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={picking}
            onClick={() => setPicking((open) => !open)}
          >
            {t('linkExisting')}
          </Button>
          {picking ? (
            <ul className="flex flex-wrap gap-2">
              {free.map((exercise) => (
                <li key={exercise.id}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPicking(false);
                      onLink(exercise.id);
                    }}
                  >
                    <Plus className="size-3.5" aria-hidden />
                    {exercise.title || typeOf(exercise.templateCode)}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </EditorCard>
  );
}
