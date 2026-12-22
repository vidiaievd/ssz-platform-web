/**
 * The authoring messages of every language a course can be explained in (plan 100), for text the
 * web writes into course material: it is stored labelled with the course's language, so it must
 * not come from the author's interface language. One lazy import per language.
 */
export const COURSE_MESSAGES: Record<string, () => Promise<{ default: unknown }>> = {
  uk: () => import('../../../../messages/uk/Authoring.json'),
  ru: () => import('../../../../messages/ru/Authoring.json'),
  nb: () => import('../../../../messages/nb/Authoring.json'),
  en: () => import('../../../../messages/en/Authoring.json'),
};
