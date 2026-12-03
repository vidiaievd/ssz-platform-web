'use client';

import { useRef, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useRouter } from '@/lib/i18n/navigation';
import { generateSlug } from '@/lib/utils/slug';
import { track } from '@/lib/analytics/track';
import { useOnboardingStore } from '../../stores/onboarding-store';
import type { OnboardingProfileValues } from '../../schemas/onboarding';
import type { OnboardingStep } from './step-indicator';
import { StepIndicator } from './step-indicator';
import { OnboardingHeader } from './onboarding-header';
import { StepProfile } from './step-profile';
import { StepTutor } from './step-tutor';

const STEP_ORDER: OnboardingStep[] = ['profile', 'prefs'];

type OnboardingShellProps = {
  initialProfileValues: OnboardingProfileValues;
};

/**
 * The tutor's onboarding: profile, then teaching details. The learner has the questionnaire of
 * plan 97 instead (`components/intake`).
 */
export function OnboardingShell({ initialProfileValues }: OnboardingShellProps) {
  const t = useTranslations('Onboarding');
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<OnboardingStep>('profile');
  const currentIdx = STEP_ORDER.indexOf(currentStep);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const profileDraft = useOnboardingStore((s) => s.profileDraft);

  useEffect(() => {
    track({ name: 'onboarding_started', role: 'tutor' });
  }, []);

  useEffect(() => {
    headingRef.current?.focus();
  }, [currentStep]);

  const stepNames = [
    t('shell.step.profile'),
    t('shell.step.tutor'),
  ];

  const progressLabel = t('progress.label', { current: currentIdx + 1, total: STEP_ORDER.length });

  function goToPrefs() {
    track({ name: 'onboarding_step_completed', step: 'profile' });
    setCurrentStep('prefs');
  }

  function goToProfile() {
    setCurrentStep('profile');
  }

  function handleDoneTutor() {
    track({ name: 'onboarding_finished', role: 'tutor' });
    const slug = generateSlug(profileDraft.displayName);
    router.replace(slug ? `/tutor/${slug}/dashboard` : '/tutor');
  }

  return (
    <>
      {/* Skip-link for keyboard users */}
      <a
        href="#onboarding-form"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:px-4 focus:py-2 focus:bg-background focus:text-foreground focus:underline"
      >
        {t('skipToForm')}
      </a>

      <OnboardingHeader />

      <div className="flex flex-col flex-1 md:block md:max-w-2xl md:mx-auto md:my-12">
        <div className="flex flex-col flex-1 md:flex-none md:rounded-(--ssz-radius-xl) md:border md:bg-surface md:shadow-(--ssz-shadow-md)">
          <div className="px-4 pt-4 pb-2 md:px-8 md:pt-8 md:pb-0">
            <StepIndicator
              currentStep={currentStep}
              progressLabel={progressLabel}
              stepNames={stepNames}
            />
          </div>
          <div id="onboarding-form" className="flex-1 px-4 py-6 md:px-8 md:pb-10">
            {currentStep === 'profile' && (
              <StepProfile initialValues={initialProfileValues} headingRef={headingRef} onNext={goToPrefs} />
            )}
            {currentStep === 'prefs' && (
              <StepTutor headingRef={headingRef} onBack={goToProfile} onDone={handleDoneTutor} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
