import type { CurriculumTree, CurriculumTreeItemNode } from '@/features/content/types';

import { getMaterialKind } from './material-kind';

/** One material of this Leksjon an exercise or an annotation may point at. */
export interface LevelMaterial {
  /** The material's own id — not the container item's. */
  id: string;
  title: string;
  /** The module holding it, shown when several modules of the Leksjon carry one. */
  moduleTitle: string | null;
}

/** A grammar rule an annotation in this Leksjon's texts may point at. */
export type LevelGrammarRule = LevelMaterial;

/** A text an exercise of this Leksjon may be written to — a reading, a recording or a video. */
export type LevelText = LevelMaterial;

/**
 * The grammar rules of the Leksjon a module belongs to.
 *
 * A course keeps its grammar in a module of its own ("Grammatikk og øvelser"),
 * while the texts that illustrate a rule sit in sibling modules — so a text's
 * own module is by itself the wrong scope, and the whole course is too wide: a
 * text should point at the grammar its reader is working through right now, not
 * at a rule from Leksjon 9.
 *
 * The tree may also be the module's own (a module opened as a material of its
 * own): its rules are then in the container's own sections, not in modules.
 *
 * Derived from the curriculum tree the editor route already loads, so scoping
 * costs no request at all.
 */
export function collectLevelGrammarRules(
  tree: CurriculumTree,
  moduleContainerId: string,
): LevelGrammarRule[] {
  return collectLevel(tree, moduleContainerId, (item) => item.itemType === 'grammar_rule');
}

/** The texts of the same Leksjon, scoped the same way. A live session is not a text. */
export function collectLevelTexts(tree: CurriculumTree, moduleContainerId: string): LevelText[] {
  return collectLevel(
    tree,
    moduleContainerId,
    (item) => item.itemType === 'lesson' && getMaterialKind(item) !== 'live',
  );
}

/** An exercise of the course, as the rule and text editors name it. */
export interface LevelExercise extends LevelMaterial {
  templateCode?: string | null;
}

/** The exercises of the same Leksjon — what «link an existing one» offers. */
export function collectLevelExercises(
  tree: CurriculumTree,
  moduleContainerId: string,
): LevelExercise[] {
  return collectLevel(tree, moduleContainerId, (item) => item.itemType === 'exercise');
}

/** Every exercise of the tree, to name one that is linked from another Leksjon. */
export function collectCourseExercises(tree: CurriculumTree): LevelExercise[] {
  const items = [
    ...tree.levels.flatMap((level) => [
      ...level.items,
      ...level.modules.flatMap((node) => [
        ...node.sections.flatMap((section) => section.items),
        ...node.ungroupedItems,
      ]),
    ]),
    ...tree.ungroupedItems,
  ];
  const byId = new Map<string, LevelExercise>();
  for (const item of items) {
    if (item.itemType !== 'exercise' || byId.has(item.refId)) continue;
    byId.set(item.refId, {
      id: item.refId,
      title: item.title ?? '',
      moduleTitle: null,
      templateCode: item.templateCode ?? null,
    });
  }
  return [...byId.values()];
}

function collectLevel(
  tree: CurriculumTree,
  moduleContainerId: string,
  wanted: (item: CurriculumTreeItemNode) => boolean,
): LevelExercise[] {
  const byId = new Map<string, LevelExercise>();

  function add(items: CurriculumTreeItemNode[], moduleTitle: string | null) {
    for (const item of items) {
      // First occurrence wins: the same material placed in two modules of a Leksjon
      // is one thing to point at, not two entries to choose between.
      if (!wanted(item) || byId.has(item.refId)) continue;
      byId.set(item.refId, {
        id: item.refId,
        title: item.title ?? '',
        moduleTitle,
        ...(item.itemType === 'exercise' && { templateCode: item.templateCode ?? null }),
      });
    }
  }

  if (moduleContainerId === tree.containerId) {
    for (const level of tree.levels) add(level.items, null);
    add(tree.ungroupedItems, null);
  } else {
    const level = tree.levels.find((l) =>
      l.modules.some((m) => m.containerId === moduleContainerId),
    );
    for (const node of level?.modules ?? []) {
      add([...node.sections.flatMap((s) => s.items), ...node.ungroupedItems], node.title);
    }
  }

  return [...byId.values()];
}
