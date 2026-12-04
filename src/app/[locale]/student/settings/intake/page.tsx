import { getLocale, getTranslations } from 'next-intl/server';

import { requireRole } from '@/lib/auth/protect';
import { getMyProfile } from '@/features/profile/api/get-my-profile';
import { getStudentIntake } from '@/features/profile/api/get-student-intake';
import { getCatalogLanguages } from '@/features/profile/api/get-catalog-languages';
import { IntakeFlow } from '@/features/profile/components/intake/intake-flow';
import { draftFromIntake } from '@/features/profile/lib/intake-rules';
import { onboardingLocale } from '@/features/profile/lib/onboarding-defaults';

/** Settings → «Questionnaire» (plan 97, step 13): the onboarding screens again, from what is saved. */
export default async function StudentIntakeSettingsPage() {
  const user = await requireRole('student');
  const [t, locale, profile, intake, catalog] = await Promise.all([
    getTranslations('Settings.intake'),
    getLocale(),
    getMyProfile(),
    getStudentIntake(),
    getCatalogLanguages(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-(--ssz-text-primary)">{t('title')}</h1>
        <p className="mt-1 text-sm text-(--ssz-text-secondary)">{t('subtitle')}</p>
      </div>
      <div className="rounded-(--ssz-radius-lg) border border-(--ssz-border-base) bg-surface p-4 md:p-6">
        <IntakeFlow
          mode="edit"
          userId={user.userId ?? ''}
          initialDraft={draftFromIntake(intake, {
            displayName: profile?.displayName ?? '',
            uiLocale: onboardingLocale(locale),
          })}
          catalog={catalog}
          savedTimezone={profile?.timezone ?? null}
        />
      </div>
    </div>
  );
}
