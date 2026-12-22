import { describe, expect, it } from 'vitest';

import { courseKeyOf, stepsAbove } from './grammar-catalog';

describe('stepsAbove', () => {
  it('counts the steps an atom is above the material', () => {
    expect(stepsAbove('C1', 'B1')).toBe(2);
    expect(stepsAbove('B2', 'b1')).toBe(1);
  });

  it('is zero for an atom at or below the level, or when a level is unknown', () => {
    expect(stepsAbove('A1', 'B1')).toBe(0);
    expect(stepsAbove('C2', undefined)).toBe(0);
    expect(stepsAbove(undefined, 'A1')).toBe(0);
  });
});

describe('courseKeyOf', () => {
  it('turns a catalogue key into a course atom key', () => {
    expect(courseKeyOf('nb:passive.s-form')).toBe('passive-s-form');
  });
});
