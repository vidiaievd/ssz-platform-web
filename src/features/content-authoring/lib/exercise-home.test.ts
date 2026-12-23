import { describe, expect, it } from 'vitest';

import { defaultHome, placeAfterHome, type ExerciseHome } from './exercise-home';

const row = (id: string, itemId: string, position: number, sectionId: string | null = null) => ({
  id,
  itemId,
  position,
  sectionId,
});

const ROWS = [
  row('r1', 'rule', 0, 'grammar'),
  row('r2', 'ex-old', 1, 'practice'),
  row('r3', 'vocab', 2),
  row('new', 'ex-new', 3),
];

describe('placeAfterHome', () => {
  it('goes after the last exercise of the same material, into its section', () => {
    expect(placeAfterHome(ROWS, 'new', 'rule', new Set(['ex-old', 'ex-new']))).toEqual({
      orderedItemIds: ['r1', 'r2', 'new', 'r3'],
      sectionId: 'practice',
    });
  });

  it('goes right after the material when it has no exercise yet', () => {
    expect(placeAfterHome(ROWS, 'new', 'rule', new Set())).toEqual({
      orderedItemIds: ['r1', 'new', 'r2', 'r3'],
      sectionId: 'grammar',
    });
  });

  it('leaves the row alone when the material is not in this module', () => {
    expect(placeAfterHome(ROWS, 'new', 'elsewhere', new Set())).toBeNull();
  });

  it('reads the order by position, not by the order it arrived in', () => {
    expect(placeAfterHome([...ROWS].reverse(), 'new', 'rule', new Set())?.orderedItemIds).toEqual([
      'r1',
      'new',
      'r2',
      'r3',
    ]);
  });
});

describe('defaultHome', () => {
  const text: ExerciseHome = { kind: 'text', id: 't', title: 'T' };

  it('takes the only choice and never guesses between two', () => {
    expect(defaultHome([text])).toBe(text);
    expect(defaultHome([text, { kind: 'rule', id: 'r', title: 'R' }])).toBeNull();
    expect(defaultHome([])).toBeNull();
  });
});
