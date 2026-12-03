/**
 * Onboard-existing branch: logged-in user without student role accepts an
 * invitation link that grants role `student` + student profile + school+group.
 * URL: /onboarding/student?token=<invitationToken>
 */
import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';

import { requireVerifiedUser } from '@/lib/auth/protect';
import { acceptSchoolInvitation } from '@/features/profile/actions/submit-intake';
import { getMyProfile } from '@/features/profile/api/get-my-profile';
import { getStudentIntake } from '@/features/profile/api/get-student-intake';
import { getCatalogLanguages } from '@/features/profile/api/get-catalog-languages';
import { StudentOnboarding } from '@/features/profile/components/intake/student-onboarding';
import { draftFromIntake } from '@/features/profile/lib/intake-rules';
import { onboardingLocale } from '@/features/profile/lib/onboarding-defaults';

type Props = {
  searchParams: Promise<{ token?: string }>;
};

export default async function OnboardStudentPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const user = await requireVerifiedUser();
  const [locale, t] = await Promise.all([getLocale(), getTranslations('Students')]);

  // Already through the questionnaire: accept the invitation and go on.
  const intake = await getStudentIntake();
  if (intake?.onboardingCompletedAt) {
    if (token) await acceptSchoolInvitation(token).catch(() => undefined);
    redirect(`/${locale}/student/dashboard`);
  }

  const [profile, catalog] = await Promise.all([getMyProfile(), getCatalogLanguages()]);

  return (
    <StudentOnboarding
      userId={user.userId ?? ''}
      initialDraft={draftFromIntake(intake, {
        displayName: profile?.displayName ?? '',
        uiLocale: onboardingLocale(locale),
      })}
      catalog={catalog}
      savedTimezone={profile?.timezone ?? null}
      banner={token ? t('onboard.invitationBanner') : undefined}
      inviteToken={token}
    />
  );
}
