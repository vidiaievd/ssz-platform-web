import { describe, expect, it } from 'vitest';

import { starterTitlesFor } from './starter-titles';

describe('starterTitlesFor', () => {
  it('reads the starter strings in the course language, whatever the interface', async () => {
    expect((await starterTitlesFor('uk'))?.practiceInstructions).toBe('Оберіть правильну відповідь.');
    expect((await starterTitlesFor('ru'))?.practiceInstructions).toBe('Выберите правильный ответ.');
    expect((await starterTitlesFor('nb'))?.practiceInstructions).toBe('Velg riktig svar.');
    expect((await starterTitlesFor('en'))?.practiceInstructions).toBe('Choose the correct answer.');
  });

  it('is null for a language without a file', async () => {
    expect(await starterTitlesFor('de')).toBeNull();
  });
});
