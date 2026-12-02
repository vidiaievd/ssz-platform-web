import { describe, expect, it } from 'vitest';

import { exerciseIdOf, openableDue, splitDue } from './due-split';

const card = (contentType: string, contentId: string, dueAt = '2026-12-02T08:00:00.000Z') => ({
  contentType,
  contentId,
  dueAt,
});

describe('splitDue (plan 96, П-17)', () => {
  it('folds an exercise and its gaps into one row, earliest due date kept', () => {
    const split = splitDue([
      card('EXERCISE', 'ex-1', '2026-12-02T09:00:00.000Z'),
      card('EXERCISE_GAP', 'ex-1#p1', '2026-12-01T09:00:00.000Z'),
      card('EXERCISE_GAP', 'ex-1#p2'),
      card('EXERCISE_GAP', 'ex-2#p1', '2026-12-02T10:00:00.000Z'),
      card('VOCABULARY_WORD', 'w-1'),
    ]);

    expect(split.words).toBe(1);
    expect(split.exercises).toEqual([
      { exerciseId: 'ex-1', cards: 3, dueAt: '2026-12-01T09:00:00.000Z' },
      { exerciseId: 'ex-2', cards: 1, dueAt: '2026-12-02T10:00:00.000Z' },
    ]);
  });

  it('counts only the words the caller can show', () => {
    const cards = [
      { ...card('VOCABULARY_WORD', 'w-1'), front: { word: 'hus' } },
      { ...card('VOCABULARY_WORD', 'w-2'), front: null },
    ];
    expect(splitDue(cards, (c) => c.front !== null).words).toBe(1);
  });

  it('ignores kinds the web cannot open', () => {
    expect(splitDue([card('GRAMMAR_ATOM', 'a-1')])).toEqual({ words: 0, exercises: [] });
  });
});

describe('exerciseIdOf', () => {
  it('reads the exercise off a gap card, not off a word', () => {
    expect(exerciseIdOf(card('EXERCISE_GAP', 'ex-9#prompt-2'))).toBe('ex-9');
    expect(exerciseIdOf(card('exercise', 'ex-9'))).toBe('ex-9');
    expect(exerciseIdOf(card('VOCABULARY_WORD', 'w-1'))).toBeNull();
    expect(exerciseIdOf(card('EXERCISE_GAP', '#broken'))).toBeNull();
  });
});

describe('openableDue', () => {
  it('words + exercises, plus what lies beyond the sample', () => {
    const split = { words: 10, exercises: [{ exerciseId: 'e', cards: 11, dueAt: '' }] };
    // 21 cards in the sample: 10 words, 11 cards of one exercise → 11 to open.
    expect(openableDue(split, 21, 21)).toBe(11);
    // 130 due in all, 100 sampled: 30 more beyond the page.
    expect(openableDue(split, 100, 130)).toBe(41);
  });
});
