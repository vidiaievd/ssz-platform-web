import type { IntakeLevel, LearnerGoal } from '@/lib/contracts/enums/learner-intake';

/**
 * The learner's onboarding questionnaire as user-profile stores it (plan 97, §4) —
 * `GET/PUT profiles/me/student/intake`. Codes only; the screens word them.
 */
export type StudentIntakeLanguage = {
  code: string;
  /** `null` — «I don't know» (a placement test later). */
  level: IntakeLevel | null;
  /** `null` only for a language added before the questionnaire existed. */
  goal: LearnerGoal | null;
  /** The exam (`exam`) or the field of work (`work`). */
  goalDetail: string | null;
  /** Text of an `other` exam or field. */
  goalNote: string | null;
  /** `YYYY-MM-DD`; `null` — no deadline, or not said. */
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
  interests: string[];
  interestNote: string | null;
  dailyGoalMin: number | null;
};

/** What `PUT …/intake` takes — the whole questionnaire, the studied languages replace the saved set. */
export type StudentIntakeInput = {
  displayName: string;
  uiLocale: string;
  explanationLanguage: string;
  nativeLanguage: string;
  languages: Array<Omit<StudentIntakeLanguage, 'goal'> & { goal: LearnerGoal }>;
  languagesOfInterest: string[];
  interests: string[];
  interestNote: string | null;
  dailyGoalMin: number;
};
