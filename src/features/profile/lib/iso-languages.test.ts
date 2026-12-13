import { describe, expect, it } from 'vitest';

import { buildLanguageOptions, getLocalizedName, languageSearchValue } from './iso-languages';

describe('language picker options', () => {
  it('names a language in the interface locale beside its endonym', () => {
    const nb = buildLanguageOptions([], 'ru').find((l) => l.code === 'nb')!;
    expect(nb.localized.toLowerCase()).toContain('норвежск');
    expect(nb.endonym.toLowerCase()).toContain('norsk');
  });

  it('finds a language by its name in the interface language, endonym, English and code', () => {
    const value = languageSearchValue(buildLanguageOptions([], 'uk').find((l) => l.code === 'nb')!).toLowerCase();
    expect(value).toContain('норвез'); // Ukrainian
    expect(value).toContain('norsk');
    expect(value).toContain('norwegian');
    expect(value).toContain('nb');
  });

  it('falls back to the English name for an unknown locale tag', () => {
    expect(getLocalizedName('de', '%%')).toBe('German');
  });
});
