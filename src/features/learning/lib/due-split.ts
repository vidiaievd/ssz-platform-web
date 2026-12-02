/**
 * What of the due queue a learner can actually open on the web (platform plan 96, П-17).
 *
 * The queue mixes three kinds of card: words, whole exercises and single gaps of an exercise
 * (`EXERCISE_GAP`, contentId `<exerciseId>#<gapKey>` — a `read_aloud` prompt, say). Words open
 * in the review session; an exercise — whether its card is for the whole or for a gap — opens
 * once, on its own page. So exercises are counted per exercise, not per card, and every «due»
 * number on the screens comes from here: a count the learner cannot open is a promise the
 * screen cannot keep (1.8-29, 1.8-33).
 */

export interface DueCardLike {
  contentType: string;
  contentId: string;
  dueAt: string;
}

/** One exercise to repeat, with every due card of it folded in. */
export interface DueExerciseGroup {
  exerciseId: string;
  /** Due cards of this exercise — the whole and its gaps. */
  cards: number;
  /** The earliest of their due dates (ISO 8601). */
  dueAt: string;
}

export interface DueSplit {
  /** Word cards — what the review session shows. */
  words: number;
  /** Exercises to repeat, earliest due first. */
  exercises: DueExerciseGroup[];
}

/** The exercise a card belongs to; null for a card that is not an exercise's. */
export function exerciseIdOf(card: { contentType: string; contentId: string }): string | null {
  const type = card.contentType.toUpperCase();
  if (type === 'EXERCISE') return card.contentId;
  if (type === 'EXERCISE_GAP') {
    const id = card.contentId.split('#')[0] ?? '';
    return id === '' ? null : id;
  }
  return null;
}

/**
 * Folds a due sample into words and exercises. `isWord` decides which word cards count —
 * the session renders only those whose text the server resolved.
 */
export function splitDue<T extends DueCardLike>(
  cards: readonly T[],
  isWord: (card: T) => boolean = (card) => card.contentType.toUpperCase() === 'VOCABULARY_WORD',
): DueSplit {
  let words = 0;
  const byExercise = new Map<string, DueExerciseGroup>();

  for (const card of cards) {
    const exerciseId = exerciseIdOf(card);
    if (exerciseId === null) {
      if (isWord(card)) words += 1;
      continue;
    }
    const group = byExercise.get(exerciseId);
    if (group === undefined) {
      byExercise.set(exerciseId, { exerciseId, cards: 1, dueAt: card.dueAt });
    } else {
      group.cards += 1;
      if (card.dueAt < group.dueAt) group.dueAt = card.dueAt;
    }
  }

  const exercises = [...byExercise.values()].sort(
    (a, b) => a.dueAt.localeCompare(b.dueAt) || a.exerciseId.localeCompare(b.exerciseId),
  );
  return { words, exercises };
}

/**
 * The «due» number for every screen: words plus exercises, plus what lies beyond the sample
 * (`totalCards` from `srs/stats/me`), which is known by count only and opens once the sample
 * is worked down.
 */
export function openableDue(split: DueSplit, sampleSize: number, totalCards: number): number {
  return split.words + split.exercises.length + Math.max(0, totalCards - sampleSize);
}
