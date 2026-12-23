/**
 * Where a new exercise is written to (plan 101, step 39). The link is set by the place the
 * author creates from; there is no «kind of exercise» field.
 */
export interface ExerciseHome {
  kind: 'text' | 'rule';
  /** The material's own id. */
  id: string;
  title: string;
  /** Set by «+ Exercise» on one atom of a rule: the whole exercise examines it. */
  atomId?: string;
}

export const homeKey = (home: ExerciseHome) => `${home.kind}:${home.id}`;

/** Preselected only when there is nothing to guess: one text and no rule, or the reverse. */
export function defaultHome(choices: ExerciseHome[]): ExerciseHome | null {
  return choices.length === 1 ? (choices[0] ?? null) : null;
}

interface DraftRow {
  id: string;
  /** The material the row places. */
  itemId: string;
  sectionId?: string | null;
  position: number;
}

/**
 * The module's order with the new row right after the last exercise already written to the
 * same material, or after the material itself when there is none. Null when the material
 * is not in this module: the row then stays where it was appended.
 */
export function placeAfterHome(
  rows: DraftRow[],
  newRowId: string,
  homeId: string,
  linkedExerciseIds: ReadonlySet<string>,
): { orderedItemIds: string[]; sectionId: string | null } | null {
  const ordered = [...rows].sort((a, b) => a.position - b.position);
  const others = ordered.filter((row) => row.id !== newRowId);
  const anchor =
    others.filter((row) => linkedExerciseIds.has(row.itemId)).at(-1) ??
    others.find((row) => row.itemId === homeId);
  if (!anchor || others.length === ordered.length) return null;

  const orderedItemIds = others.map((row) => row.id);
  orderedItemIds.splice(orderedItemIds.indexOf(anchor.id) + 1, 0, newRowId);
  return { orderedItemIds, sectionId: anchor.sectionId ?? null };
}
