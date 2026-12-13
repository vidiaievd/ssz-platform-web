/**
 * What the public site may promise today (spec 20 §3.4). A block about something not built yet reads
 * its flag and hides or says «coming» — it is never commented out. Flip a flag in the same change
 * that ships the thing.
 */
export const MARKETING_FLAGS = {
  /** VoxOrd is in Google Play (plan 91, phase 6, step 4). Until then no store badge and no `/app` page. */
  appPublished: false,
  /** The norskprøven track and the «Exam» plan (after launch, plan 92 §5). */
  examTrack: false,
  /** Schools pay for their plan on the site (not before launch, plan 91 §1). Until then school prices are a guide. */
  schoolBilling: false,
  /**
   * Grammar rules are shown in the learner's review queue (plan 63, phase 7). Until then rule cards are
   * shadow — scheduled and pulled by mistakes, but not listed by `GET srs/due` — so the site says
   * «coming» about rules in review (OQ-154).
   */
  grammarReview: false,
  /**
   * A school can give its groups the platform's own published courses (not built: a school teaches
   * the courses it made). Until then `/for-schools` says «coming» about it (spec 20 §5.2, block 8).
   */
  schoolPlatformCourses: false,
} as const;

export type MarketingFlag = keyof typeof MARKETING_FLAGS;
