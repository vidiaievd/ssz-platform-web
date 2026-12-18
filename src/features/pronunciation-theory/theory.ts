import {
  PRONUNCIATION_THEORY_ATOM_TABS,
  PRONUNCIATION_THEORY_LOCALES,
  PRONUNCIATION_THEORY_NAMES,
  PRONUNCIATION_THEORY_TABS,
  PRONUNCIATION_THEORY_VERSION,
} from './version';

/*
 * The pronunciation theory pages (plan 91-pronunciation, Ф6 / T3): built by pronunciation-theory/scripts/build.py
 * into public/pronunciation-theory/<version>/<locale>.html; the app shows one in an iframe of a pop-up.
 */

export type TheoryTab = (typeof PRONUNCIATION_THEORY_TABS)[number];
export type TheoryLocale = (typeof PRONUNCIATION_THEORY_LOCALES)[number];

export function isTheoryTab(value: string): value is TheoryTab {
  return (PRONUNCIATION_THEORY_TABS as readonly string[]).includes(value);
}

/** The page of the app's language; a language the theory is not written in reads the English one. */
export function theoryLocale(appLocale: string): TheoryLocale {
  return (PRONUNCIATION_THEORY_LOCALES as readonly string[]).includes(appLocale)
    ? (appLocale as TheoryLocale)
    : 'en';
}

/** The tab that explains a sound atom (`nb:kj` → `konsonanter`); null for a sound the theory does not name. */
export function tabOfAtom(atomId: string | null | undefined): TheoryTab | null {
  if (atomId === null || atomId === undefined) return null;
  return PRONUNCIATION_THEORY_ATOM_TABS[atomId] ?? null;
}

/** The theory is of Norwegian (bokmål, east Norwegian norm): courses in `nb` (and the older `no`) get it. */
export function teachesTheory(language: string | null | undefined): boolean {
  return language === 'nb' || language === 'no';
}

export function theoryNames(appLocale: string): (typeof PRONUNCIATION_THEORY_NAMES)[TheoryLocale] {
  return PRONUNCIATION_THEORY_NAMES[theoryLocale(appLocale)];
}

/** The page, in the app's theme (`?theme=`; none — the system's), opened on a tab (`#vokaler`). */
export function theoryUrl({
  locale,
  theme,
  tab,
}: {
  locale: string;
  theme?: string | null;
  tab: TheoryTab;
}): string {
  const query = theme === 'light' || theme === 'dark' ? `?theme=${theme}` : '';
  return `/pronunciation-theory/${PRONUNCIATION_THEORY_VERSION}/${theoryLocale(locale)}.html${query}#${tab}`;
}

/** The tab a page's hash names (`#tonemer`); the page itself shows the first one for anything else. */
export function tabOfHash(hash: string): TheoryTab | null {
  const id = hash.replace(/^#/, '');
  return isTheoryTab(id) ? id : null;
}

const LAST_TAB_KEY = 'ssz:pronunciation:theory-tab';

/** The tab the learner left the theory on, so «Theory» without a sound reopens where they were. */
export function readLastTab(): TheoryTab | null {
  try {
    const v = window.localStorage.getItem(LAST_TAB_KEY);
    return v !== null && isTheoryTab(v) ? v : null;
  } catch {
    return null;
  }
}

export function rememberTab(tab: TheoryTab): void {
  try {
    window.localStorage.setItem(LAST_TAB_KEY, tab);
  } catch {
    // No storage: the theory opens on its first tab next time.
  }
}
