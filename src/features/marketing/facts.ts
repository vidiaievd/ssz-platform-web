/**
 * Numbers about the product the site states (spec 20 §3.4; messaging §5 «use as numbers, not
 * adjectives»). Each one is checked against the product, not estimated — change it here when the
 * product changes, and every page follows.
 */
export const MARKETING_FACTS = {
  /** Explanation languages: uk / ru / en / nb (the interface locales). */
  explanationLanguages: 4,
  /** Exercise templates a learner can meet, web and VoxOrd alike. */
  exerciseTypes: 20,
  /** CEFR range of the courses sold at launch (plan 91 §1). */
  courseLevels: 'B1–B2',
  /** VoxOrd keeps downloaded courses and word review working without a network. */
  offlineApp: true,
} as const;
