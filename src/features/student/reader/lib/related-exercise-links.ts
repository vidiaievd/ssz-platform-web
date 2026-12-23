import type { UnitContentsResult } from '@/features/learning';

import { buildItemHref, isPracticeSection, practiceItemId } from './map-reader-data';

export interface RelatedExerciseLink {
  href: string;
  /** The exercise's title, or the practice section's; null when neither has one. */
  title: string | null;
  /** How many of the related exercises that page holds. */
  count: number;
}

/**
 * Where the learner does the exercises of a text or a rule: only those standing in this
 * unit have a page to go to. Exercises of one practice section share its page.
 */
export function relatedExerciseLinks(
  contents: UnitContentsResult,
  courseId: string,
  exerciseIds: ReadonlySet<string>,
): RelatedExerciseLink[] {
  const links = new Map<string, RelatedExerciseLink>();
  const add = (itemId: string, title: string | null) => {
    const href = buildItemHref(courseId, contents.moduleId, itemId);
    const existing = links.get(href);
    if (existing) existing.count += 1;
    else links.set(href, { href, title, count: 1 });
  };
  const related = (item: UnitContentsResult['ungroupedItems'][number]) =>
    item.contentType === 'EXERCISE' && exerciseIds.has(item.contentId);

  for (const section of contents.sections) {
    const collapsed = isPracticeSection(section);
    for (const item of section.items.filter(related)) {
      if (collapsed) add(practiceItemId(section.id), section.title);
      else add(item.id, item.title);
    }
  }
  for (const item of contents.ungroupedItems.filter(related)) add(item.id, item.title);

  return [...links.values()];
}
