/**
 * Product screens the site shows (spec 20 §8; brief «the product is the illustration»). They are
 * shot on the stand with demo data by `scripts/shoot-product-screens.mjs` (platform plan 108).
 * A screen not shot yet has `shot: false` and `ProductShot` draws a placeholder of the same size,
 * so pages are laid out once and the pictures drop in without moving anything.
 */

/** How the screen is framed: a desktop window or an upright phone. */
export type ShotFrame = 'desktop' | 'phone';

export type ProductShotId =
  | 'soundFeedbackCard'
  | 'soundSessionStep'
  | 'readAloudMarked'
  | 'lessonText'
  | 'precheckAnswer'
  | 'assistantAnswer'
  | 'selfCheckModel'
  | 'reviewQueueCard'
  | 'myWords'
  | 'phoneLessonReview'
  | 'reviewQueueAiDraft'
  | 'groupSchedule'
  | 'exerciseBuilder'
  | 'groupProgress'
  | 'schoolAiSettings';

export type ProductShotEntry = {
  frame: ShotFrame;
  /** Whether the files exist: light and dark, in every language of `SHOT_LOCALES`. */
  shot: boolean;
};

/** Pixel size of the files of each frame; the placeholder keeps the same proportions. */
export const SHOT_SIZE: Record<ShotFrame, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 780, height: 1688 },
};

/** Languages the screens are shot in (OQ-229); the other locales show the first one. */
export const SHOT_LOCALES = ['en', 'nb'] as const;

export type ShotTheme = 'light' | 'dark';

/** Where `scripts/shoot-product-screens.mjs` puts a file, as the site asks for it. */
export function shotSrc(shot: ProductShotId, locale: string, theme: ShotTheme): string {
  const shotLocale = SHOT_LOCALES.find((l) => l === locale) ?? SHOT_LOCALES[0];
  return `/marketing/shots/${shotLocale}/${shot}-${theme}.webp`;
}

/** Spec 20 §8, in its order (numbers in the comments). */
export const PRODUCT_SHOTS: Record<ProductShotId, ProductShotEntry> = {
  soundFeedbackCard: { frame: 'phone', shot: false }, // 1
  soundSessionStep: { frame: 'phone', shot: false }, // 2
  readAloudMarked: { frame: 'desktop', shot: false }, // 3
  lessonText: { frame: 'desktop', shot: true }, // 4
  precheckAnswer: { frame: 'desktop', shot: false }, // 5
  assistantAnswer: { frame: 'desktop', shot: false }, // 6
  selfCheckModel: { frame: 'desktop', shot: true }, // 7
  reviewQueueCard: { frame: 'desktop', shot: true }, // 8
  myWords: { frame: 'desktop', shot: true }, // 9
  phoneLessonReview: { frame: 'phone', shot: true }, // 10
  reviewQueueAiDraft: { frame: 'desktop', shot: false }, // 11
  groupSchedule: { frame: 'desktop', shot: true }, // 12
  exerciseBuilder: { frame: 'desktop', shot: true }, // 13
  groupProgress: { frame: 'desktop', shot: true }, // 14
  schoolAiSettings: { frame: 'desktop', shot: true }, // 15
};
