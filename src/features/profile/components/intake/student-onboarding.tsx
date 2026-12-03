'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';

import { OnboardingHeader } from '../onboarding/onboarding-header';

// Client only: the flow resumes the draft kept in localStorage, which the server cannot see.
const IntakeFlow = dynamic(() => import('./intake-flow').then((m) => m.IntakeFlow), { ssr: false });
import type { StudentIntakeDraft } from '../../lib/intake-rules';

type Props = {
  userId: string;
  initialDraft: StudentIntakeDraft;
  catalog: string[] | null;
  savedTimezone: string | null;
  /** A line above the questionnaire, e.g. the invitation being accepted. */
  banner?: string;
  /** An invitation accepted once the questionnaire is saved. */
  inviteToken?: string;
};

/** The learner's first onboarding (plan 97, step 12): the questionnaire on its own page. */
export function StudentOnboarding({ userId, initialDraft, catalog, savedTimezone, banner, inviteToken }: Props) {
  const t = useTranslations('Onboarding');
  return (
    <>
      <a
        href="#onboarding-form"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:px-4 focus:py-2 focus:bg-background focus:text-foreground focus:underline"
      >
        {t('skipToForm')}
      </a>
      <OnboardingHeader />
      <div className="flex flex-col flex-1 md:block md:max-w-2xl md:mx-auto md:my-12">
        <div
          id="onboarding-form"
          className="flex-1 px-4 py-6 md:rounded-(--ssz-radius-xl) md:border md:bg-surface md:px-8 md:py-8 md:shadow-(--ssz-shadow-md)"
        >
          {banner && (
            <p className="mb-6 rounded-lg border bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:bg-sky-900/30 dark:text-sky-300">
              {banner}
            </p>
          )}
          <IntakeFlow
            mode="onboarding"
            userId={userId}
            initialDraft={initialDraft}
            catalog={catalog}
            savedTimezone={savedTimezone}
            inviteToken={inviteToken}
          />
        </div>
      </div>
    </>
  );
}
