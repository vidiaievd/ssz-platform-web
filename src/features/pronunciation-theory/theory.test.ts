// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';

import {
  readLastTab,
  rememberTab,
  tabOfAtom,
  tabOfHash,
  teachesTheory,
  theoryLocale,
  theoryUrl,
} from './theory';
import {
  PRONUNCIATION_THEORY_ATOM_TABS,
  PRONUNCIATION_THEORY_TABS,
  PRONUNCIATION_THEORY_VERSION,
} from './version';

describe('pronunciation theory (plan 91-pronunciation, Ф6 / T3)', () => {
  afterEach(() => window.localStorage.clear());

  it('opens the page of the app language, English for a language it is not written in', () => {
    expect(theoryLocale('uk')).toBe('uk');
    expect(theoryLocale('nb')).toBe('nb');
    expect(theoryLocale('de')).toBe('en');
  });

  it('builds the versioned url with the theme and the tab', () => {
    expect(theoryUrl({ locale: 'ru', theme: 'dark', tab: 'tonemer' })).toBe(
      `/pronunciation-theory/${PRONUNCIATION_THEORY_VERSION}/ru.html?theme=dark#tonemer`,
    );
    // No theme the page knows: it follows the system's.
    expect(theoryUrl({ locale: 'en', theme: 'system', tab: 'vokaler' })).toBe(
      `/pronunciation-theory/${PRONUNCIATION_THEORY_VERSION}/en.html#vokaler`,
    );
  });

  it('sends every sound of the session to the tab of its type', () => {
    expect(tabOfAtom('nb:kj')).toBe('konsonanter');
    expect(tabOfAtom('nb:tone')).toBe('tonemer');
    expect(tabOfAtom('nb:schwa')).toBe('trykklett');
    expect(tabOfAtom('nb:l')).toBe('kjente');
    expect(tabOfAtom('nb:vowel_length')).toBe('vokaler');
    expect(tabOfAtom('nb:unknown')).toBeNull();
    expect(tabOfAtom(undefined)).toBeNull();
    // The 13 atoms of the catalogue (content-service prisma/data/sound-atoms.ts), each on a tab that exists.
    const families = [
      'kj',
      'sj',
      'y',
      'uu',
      'oe',
      'ae',
      'vowel_length',
      'tone',
      'l',
      'h',
      'retroflex',
      'schwa',
      'r',
    ];
    for (const f of families)
      expect(PRONUNCIATION_THEORY_TABS).toContain(PRONUNCIATION_THEORY_ATOM_TABS[`nb:${f}`]);
  });

  it('is offered for Norwegian only', () => {
    expect(teachesTheory('nb')).toBe(true);
    expect(teachesTheory('no')).toBe(true);
    expect(teachesTheory('en')).toBe(false);
    expect(teachesTheory(undefined)).toBe(false);
  });

  it('reads a tab from a hash and remembers the last one', () => {
    expect(tabOfHash('#lesing')).toBe('lesing');
    expect(tabOfHash('#nope')).toBeNull();
    expect(readLastTab()).toBeNull();
    rememberTab('diftonger');
    expect(readLastTab()).toBe('diftonger');
    window.localStorage.setItem('ssz:pronunciation:theory-tab', 'garbage');
    expect(readLastTab()).toBeNull();
  });
});
