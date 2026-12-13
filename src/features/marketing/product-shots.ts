/**
 * Product screens the site shows (spec 20 §8; brief «the product is the illustration»). Until they
 * are shot on the stand with the launch course (spec 20 §9, step 11) every entry has no files and
 * `ProductShot` draws a placeholder of the same size, so pages are laid out once and the pictures
 * drop in without moving anything.
 *
 * Files go to `public/marketing/shots/<id>-<theme>.webp` (one set per locale where the screen
 * carries interface text — step 11 adds the locale to the path when it gets there).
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
  /** Light and dark versions; `null` until the screen is shot. */
  files: { light: string; dark: string } | null;
};

/** Pixel size of the files of each frame; the placeholder keeps the same proportions. */
export const SHOT_SIZE: Record<ShotFrame, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};

/** Spec 20 §8, in its order (numbers in the comments). */
export const PRODUCT_SHOTS: Record<ProductShotId, ProductShotEntry> = {
  soundFeedbackCard: { frame: 'phone', files: null }, // 1
  soundSessionStep: { frame: 'phone', files: null }, // 2
  readAloudMarked: { frame: 'desktop', files: null }, // 3
  lessonText: { frame: 'desktop', files: null }, // 4
  precheckAnswer: { frame: 'desktop', files: null }, // 5
  assistantAnswer: { frame: 'desktop', files: null }, // 6
  selfCheckModel: { frame: 'desktop', files: null }, // 7
  reviewQueueCard: { frame: 'desktop', files: null }, // 8
  myWords: { frame: 'desktop', files: null }, // 9
  phoneLessonReview: { frame: 'phone', files: null }, // 10
  reviewQueueAiDraft: { frame: 'desktop', files: null }, // 11
  groupSchedule: { frame: 'desktop', files: null }, // 12
  exerciseBuilder: { frame: 'desktop', files: null }, // 13
  groupProgress: { frame: 'desktop', files: null }, // 14
  schoolAiSettings: { frame: 'desktop', files: null }, // 15
};
