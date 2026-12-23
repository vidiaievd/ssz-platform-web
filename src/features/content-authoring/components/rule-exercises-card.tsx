'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import type { Container } from '@/features/content/types';

import { useSetRuleLink } from '../api/use-exercise-links';
import { useRuleExamination } from '../api/use-rule-examination';
import type { LevelExercise } from '../lib/level-grammar-rules';
import { MaterialExercisesCard } from './material-exercises-card';

/** A rule's pool, each exercise with the atoms of this rule it examines. */
export function RuleExercisesCard({
  ruleId,
  ruleTitle,
  container,
  levelExercises,
  courseExercises,
  unsaved,
}: {
  ruleId: string;
  ruleTitle: string;
  container: Container;
  levelExercises: LevelExercise[];
  courseExercises: LevelExercise[];
  unsaved?: boolean;
}) {
  const t = useTranslations('Authoring.materialExercises');
  const { pool, atoms, byExercise } = useRuleExamination(ruleId);
  const setLink = useSetRuleLink();
  const write = (exerciseId: string, linked: boolean) =>
    setLink.mutate(
      { ruleId, exerciseId, linked },
      { onError: () => toast.error(t('saveFailed')) },
    );

  return (
    <MaterialExercisesCard
      home={{ kind: 'rule', id: ruleId, title: ruleTitle }}
      container={container}
      linked={pool.data ?? []}
      levelExercises={levelExercises}
      courseExercises={courseExercises}
      loadFailed={pool.isError}
      unsaved={unsaved}
      onLink={(exerciseId) => write(exerciseId, true)}
      onUnlink={(exerciseId) => write(exerciseId, false)}
      note={(exerciseId) => {
        const ids = byExercise.get(exerciseId);
        if (!ids) return null;
        return (
          <span className="text-xs text-muted-foreground">
            {ids.length === 0
              ? t('noAtom')
              : atoms
                  .filter((atom) => ids.includes(atom.id))
                  .map((atom) => atom.title)
                  .join(', ')}
          </span>
        );
      }}
    />
  );
}
