'use client';

import { useQueries } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

import type { ExerciseTargets } from '../types';

import { authoringKeys } from './keys';
import { useRulePool } from './use-exercise-links';
import { useGrammarAtoms } from './use-grammar-atoms';

/**
 * Which atoms of a rule its pooled exercises examine — what shows an author the part of a
 * rule that is only explained.
 */
export function useRuleExamination(ruleId: string) {
  const locale = useLocale();
  const pool = useRulePool(ruleId);
  const atoms = useGrammarAtoms(ruleId);
  const exerciseIds = (pool.data ?? []).map((entry) => entry.exerciseId);

  const targets = useQueries({
    queries: exerciseIds.map((exerciseId) => ({
      queryKey: [...authoringKeys.exerciseTargets(exerciseId), locale],
      queryFn: async () => {
        const res = await fetch(`/api/content/exercises/${exerciseId}/targets?locale=${locale}`);
        if (!res.ok) throw new Error('Failed to read what this exercise is about');
        return res.json() as Promise<ExerciseTargets>;
      },
    })),
  });

  /** Atom ids of this rule examined by each exercise; absent while still being read. */
  const byExercise = new Map<string, string[]>();
  exerciseIds.forEach((exerciseId, index) => {
    const data = targets[index]?.data;
    if (!data) return;
    const addressed = new Set(
      data.items.flatMap((item) =>
        item.targets.flatMap((target) => [target.atomId, target.catalogAtomId ?? target.atomId]),
      ),
    );
    byExercise.set(
      exerciseId,
      (atoms.data ?? [])
        .filter(
          (atom) =>
            addressed.has(atom.id) ||
            (atom.catalogAtomId != null && addressed.has(atom.catalogAtomId)),
        )
        .map((atom) => atom.id),
    );
  });

  const countOf = (atomId: string) =>
    [...byExercise.values()].filter((ids) => ids.includes(atomId)).length;

  return {
    pool,
    atoms: atoms.data ?? [],
    byExercise,
    countOf,
    /** False until every exercise has been read: a count of zero would be a guess. */
    counted: pool.data !== undefined && byExercise.size === exerciseIds.length,
  };
}
