import type { CurriculumTreeItemNode } from '@/features/content/types';

import type { ExerciseHome } from './exercise-home';
import { getMaterialKind } from './material-kind';

/** The texts and rules among a module's rows — what a new exercise there may be for. */
export function exerciseHomesOf(items: CurriculumTreeItemNode[]): ExerciseHome[] {
  const homes = new Map<string, ExerciseHome>();
  for (const item of items) {
    const kind =
      item.itemType === 'grammar_rule'
        ? 'rule'
        : item.itemType === 'lesson' && getMaterialKind(item) !== 'live'
          ? 'text'
          : null;
    if (kind) homes.set(item.refId, { kind, id: item.refId, title: item.title ?? '' });
  }
  return [...homes.values()];
}
