import type { CefrStarterTitles } from '../actions/apply-starter-scaffold';

type StarterStrings = {
  createCourse: {
    starter: {
      moduleTitle: string;
      vocabularyTitle: string;
      readingTitle: string;
      listeningTitle: string;
      practiceInstructions: string;
    };
  };
};

// One lazy import per language: only the course's own file is fetched.
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  uk: () => import('../../../../messages/uk/Authoring.json'),
  ru: () => import('../../../../messages/ru/Authoring.json'),
  nb: () => import('../../../../messages/nb/Authoring.json'),
  en: () => import('../../../../messages/en/Authoring.json'),
};

/**
 * The CEFR starter's titles and its practice instruction in the course's language of
 * explanations (plan 100): the instruction is written into the exercise and labelled with that
 * language, so it must not come from the author's interface language. `null` when the language
 * has no file — the caller then falls back to the interface language.
 */
export async function starterTitlesFor(language: string): Promise<CefrStarterTitles | null> {
  const load = LOADERS[language];
  if (!load) return null;
  try {
    const starter = ((await load()).default as StarterStrings).createCourse.starter;
    return {
      module: starter.moduleTitle,
      vocabulary: starter.vocabularyTitle,
      reading: starter.readingTitle,
      listening: starter.listeningTitle,
      practiceInstructions: starter.practiceInstructions,
    };
  } catch {
    return null;
  }
}
