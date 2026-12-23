import { keyFactory } from '@/lib/query/keys';

import type { AuthoringFilters, ContainerListQuery } from '../types';

export const authoringKeys = keyFactory('authoring', {
  containers: (filters?: AuthoringFilters | ContainerListQuery) =>
    ['containers', filters ?? {}] as const,
  container: (id: string) => ['container', id] as const,
  preflight: (id: string) => ['preflight', id] as const,
  activity: (id: string) => ['activity', id] as const,
  coverage: (id: string, version: string) => ['coverage', id, version] as const,
  /** Prefix of every coverage query — an override moves the module's strip and the course's. */
  coverageAll: () => ['coverage'] as const,
  atomCoverage: (id: string, version: string) => ['atom-coverage', id, version] as const,
  coverageRecipe: (id: string) => ['coverage-recipe', id] as const,
  /** Prefix of every course recipe — each carries the workspace's as `inherited`. */
  coverageRecipeAll: () => ['coverage-recipe'] as const,
  workspaceRecipe: (schoolId: string) => ['workspace-recipe', schoolId] as const,
  workspaceRecipeCourses: (schoolId: string) => ['workspace-recipe-courses', schoolId] as const,
  courseResult: (id: string) => ['course-result', id] as const,
  exerciseAxes: (id: string) => ['exercise-axes', id] as const,
  courseDictionary: (exerciseId: string, pos: string, lang: string) =>
    ['course-dictionary', exerciseId, pos, lang] as const,
  lessons: (containerId: string) => ['lessons', containerId] as const,
  lesson: (id: string) => ['lesson', id] as const,
  lessonVariants: (lessonId: string) => ['lesson-variants', lessonId] as const,
  lessonParagraphs: (lessonId: string, variantId: string) =>
    ['lesson-paragraphs', lessonId, variantId] as const,
  lessonGlossaryMarks: (lessonId: string, variantId: string) =>
    ['lesson-glossary-marks', lessonId, variantId] as const,
  lessonTextSpans: (lessonId: string, variantId: string) =>
    ['lesson-text-spans', lessonId, variantId] as const,
  lessonCues: (lessonId: string, variantId: string) =>
    ['lesson-cues', lessonId, variantId] as const,
  lessonListeningStages: (lessonId: string, variantId: string) =>
    ['lesson-listening-stages', lessonId, variantId] as const,
  lessonVideoQuestion: (lessonId: string, variantId: string) =>
    ['lesson-video-question', lessonId, variantId] as const,
  vocabularyLists: (containerId: string) => ['vocabulary-lists', containerId] as const,
  vocabularyList: (listId: string) => ['vocabulary-list', listId] as const,
  vocabularyItems: (listId: string, page: number) =>
    ['vocabulary-list', listId, 'items', page] as const,
  vocabularyItemsAll: (listId: string) => ['vocabulary-list', listId, 'items'] as const,
  vocabularyItem: (listId: string, itemId: string) => ['vocabulary-item', listId, itemId] as const,
  grammarRules: (containerId: string) => ['grammar-rules', containerId] as const,
  grammarRule: (id: string) => ['grammar-rule', id] as const,
  grammarExplanations: (ruleId: string) => ['grammar-explanations', ruleId] as const,
  grammarAtoms: (ruleId: string) => ['grammar-atoms', ruleId] as const,
  grammarCatalog: (language: string, locale: string) =>
    ['grammar-catalog', language, locale] as const,
  exercises: (containerId: string) => ['exercises', containerId] as const,
  exerciseRuleLinks: (exerciseId: string) => ['exercise-rule-links', exerciseId] as const,
  exerciseTexts: (exerciseId: string) => ['exercise-texts', exerciseId] as const,
  lessonExercises: (lessonId: string) => ['lesson-exercises', lessonId] as const,
  grammarExamples: (lessonId: string) => ['grammar-examples', lessonId] as const,
  rulePool: (ruleId: string) => ['grammar-rule-pool', ruleId] as const,
  exerciseTargets: (exerciseId: string) => ['exercise-targets', exerciseId] as const,
  exerciseTargetSuggestions: (exerciseId: string) =>
    ['exercise-target-suggestions', exerciseId] as const,
  exercise: (id: string) => ['exercise', id] as const,
  sections: (containerId: string) => ['sections', containerId] as const,
  versions: (containerId: string) => ['versions', containerId] as const,
  contentCounts: (containerId: string) => ['content-counts', containerId] as const,
  enrollmentCount: (containerId: string) => ['enrollment-count', containerId] as const,
  tree: (containerId: string, versionId: string) => ['tree', containerId, versionId] as const,
  tags: (entityType: string, entityId: string) => ['tags', entityType, entityId] as const,
  shares: (entityType: string, entityId: string) => ['shares', entityType, entityId] as const,
});
