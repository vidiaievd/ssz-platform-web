import type { IntakeLevel, LearnerGoal } from '@/lib/contracts/enums/learner-intake';

/*
 * The learner's onboarding questionnaire as user-profile stores it (plan 97, §4) —
 * `GET/PUT profiles/me/student/intake`. Codes only; the screens word them.
 */

/** One reason the learner studies a language (plan 91, П-22). */
export type StudentIntakeGoal = {
  goal: LearnerGoal;
  /** The exam (`exam`) or the field of work (`work`). */
  goalDetail: string | null;
  /** Text of an `other` exam or field. */
  goalNote: string | null;
};

export type StudentIntakeLanguage = {
  code: string;
  /** `null` — «I don't know» (a placement test later). */
  level: IntakeLevel | null;
  /**
   * In the learner's order: the first is the main goal (course choice reads it), the others stand
   * beside it. Empty only for a language added before the questionnaire existed.
   */
  goals: StudentIntakeGoal[];
  /** `YYYY-MM-DD`, one per language; `null` — no deadline, or not said. */
  deadline: string | null;
};

export type StudentIntake = {
  /** `null` — onboarding not done: the student pages open it on this mark alone. */
  onboardingCompletedAt: string | null;
  displayName: string;
  uiLocale: string;
  /** `null` — the interface language. */
  explanationLanguage: string | null;
  nativeLanguage: string | null;
  languages: StudentIntakeLanguage[];
  languagesOfInterest: string[];
  /** Main interests — up to three, the own one counted when it is main (plan 91, П-22б). */
  interests: string[];
  extraInterests: string[];
  interestNote: string | null;
  /** The own interest is an extra one. */
  interestNoteExtra: boolean;
  dailyGoalMin: number | null;
};

/** What `PUT …/intake` takes — the whole questionnaire, the studied languages replace the saved set. */
export type StudentIntakeInput = {
  displayName: string;
  uiLocale: string;
  explanationLanguage: string;
  nativeLanguage: string;
  languages: StudentIntakeLanguage[];
  languagesOfInterest: string[];
  interests: string[];
  extraInterests: string[];
  interestNote: string | null;
  interestNoteExtra: boolean;
  dailyGoalMin: number;
};
