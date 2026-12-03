import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';

import { requireVerifiedUser } from '@/lib/auth/protect';
import { getMyProfile } from '@/features/profile/api/get-my-profile';
import { getTutorProfile } from '@/features/profile/api/get-tutor-profile';
import { getStudentIntake } from '@/features/profile/api/get-student-intake';
import { getCatalogLanguages } from '@/features/profile/api/get-catalog-languages';
import { OnboardingShell } from '@/features/profile/components/onboarding/shell';
import { StudentOnboarding } from '@/features/profile/components/intake/student-onboarding';
import { draftFromIntake } from '@/features/profile/lib/intake-rules';
import { onboardingLocale } from '@/features/profile/lib/onboarding-defaults';

export default async function OnboardingPage() {
  const [user, locale] = await Promise.all([requireVerifiedUser(), getLocale()]);

  if (user.roles.includes('tutor')) {
    // Step navigation is client-side (no URL changes), so the server component renders once.
    const [profile, tutorProfile] = await Promise.all([getMyProfile(), getTutorProfile()]);
    if (tutorProfile) redirect(`/${locale}/tutor`);

    const detectedTimezone =
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';
    return (
      <OnboardingShell
        initialProfileValues={{
          displayName: profile?.displayName ?? '',
          firstName: undefined,
          lastName: undefined,
          timezone: profile?.timezone || detectedTimezone,
          uiLocale: onboardingLocale(locale),
          bio: profile?.bio ?? undefined,
        }}
      />
    );
  }

  // The learner: the questionnaire of plan 97, opened on its mark alone (not on a student row —
  // a setting saved from VoxOrd creates an empty one).
  const [profile, intake, catalog] = await Promise.all([getMyProfile(), getStudentIntake(), getCatalogLanguages()]);
  if (intake?.onboardingCompletedAt) redirect(`/${locale}/student/home`);

  return (
    <StudentOnboarding
      userId={user.userId ?? ''}
      initialDraft={draftFromIntake(intake, {
        displayName: profile?.displayName ?? '',
        uiLocale: onboardingLocale(locale),
      })}
      catalog={catalog}
      savedTimezone={profile?.timezone ?? null}
    />
  );
}
