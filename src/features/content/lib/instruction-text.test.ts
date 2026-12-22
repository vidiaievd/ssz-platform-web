import { describe, expect, it } from 'vitest';

import type { ExerciseInstruction } from '../types';
import { pickInstruction, primaryHintText, primaryInstructionText } from './instruction-text';

const row = (lang: string, text: string, hint: string | null = null): ExerciseInstruction => ({
  id: lang,
  exerciseId: 'e',
  instructionLanguage: lang,
  instructionText: text,
  hintText: hint,
});

const list = [row('nb', 'NB', 'hint-nb'), row('en', 'EN', 'hint-en'), row('ru', 'RU', 'hint-ru')];

describe('pickInstruction', () => {
  it('prefers the learner language', () => {
    expect(pickInstruction(list, { learnerLanguage: 'ru', sourceLanguage: 'nb' })?.id).toBe('ru');
  });

  it('then the exercise language', () => {
    expect(pickInstruction(list, { learnerLanguage: 'uk', sourceLanguage: 'ru' })?.id).toBe('ru');
  });

  it('then en, even when it is not first', () => {
    expect(pickInstruction(list, { sourceLanguage: 'uk' })?.id).toBe('en');
    expect(pickInstruction(list)?.id).toBe('en');
  });

  it('falls back to the first row when nothing matches', () => {
    expect(pickInstruction([row('nb', 'NB'), row('ru', 'RU')], { sourceLanguage: 'uk' })?.id).toBe(
      'nb',
    );
  });

  it('answers null for no rows', () => {
    expect(pickInstruction(null)).toBeNull();
    expect(pickInstruction([])).toBeNull();
  });
});

describe('primary texts', () => {
  it('take text and hint from the same row', () => {
    const langs = { sourceLanguage: 'ru' };
    expect(primaryInstructionText(list, langs)).toBe('RU');
    expect(primaryHintText(list, langs)).toBe('hint-ru');
  });
});
