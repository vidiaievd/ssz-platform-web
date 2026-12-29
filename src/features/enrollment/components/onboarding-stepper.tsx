'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';

import { onboardingSteps, resolveNextStatus } from '@/lib/enrollment/status';
import { AvailabilityStep } from '@/features/enrollment/components/availability-step';
import { AgeBandStep } from '@/features/enrollment/components/age-band-step';
import { InterviewBookingStep } from '@/features/enrollment/components/interview-booking-step';
import type { Membership, SchoolOnboardingSettings } from '@/features/enrollment/types';

type Props = {
  membership: Membership;
  settings: SchoolOnboardingSettings;
};

export function OnboardingStepper({ membership, settings }: Props) {
  const t = useTranslations('Enrollment.Onboarding');
  const router = useRouter();

  const steps = onboardingSteps(settings);
  const [stepIndex, setStepIndex] = useState(0);
  const [done, setDone] = useState(false);
  const stepContentRef = useRef<HTMLDivElement>(null);
  const prevStepIndex = useRef(stepIndex);

  useEffect(() => {
    if (stepIndex !== prevStepIndex.current) {
      prevStepIndex.current = stepIndex;
      stepContentRef.current?.focus();
    }
  }, [stepIndex]);

  async function advanceOrFinish() {
    const next = stepIndex + 1;
    if (next >= steps.length) {
      await finish();
    } else {
      setStepIndex(next);
    }
  }

  async function finish() {
    const nextStatus = resolveNextStatus(membership, settings);
    try {
      const res = await fetch(`/api/enrollment/memberships/${membership.id}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: membership.schoolId, to: nextStatus }),
      });
      if (!res.ok) throw new Error('Transition failed');
      setDone(true);
    } catch {
      toast.error(t('finishFailed'));
    }
  }

  // A school that asks for nothing: onboarding completes by itself, once.
  const autoFinished = useRef(false);
  useEffect(() => {
    if (steps.length > 0 || autoFinished.current) return;
    autoFinished.current = true;
    void finish();
  });

  if (done) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <CheckCircle2 className="h-12 w-12 text-green-500" />
        <h2 className="text-xl font-semibold text-(--ssz-text-primary)">
          {t('allDoneTitle')}
        </h2>
        <p className="max-w-sm text-sm text-(--ssz-text-secondary)">
          {t('allDoneReview')}
        </p>
        <button
          onClick={() => router.push('/student/dashboard')}
          className="mt-4 rounded-lg bg-(--ssz-primary) px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          {t('goToDashboard')}
        </button>
      </div>
    );
  }

  if (steps.length === 0) return null;

  const currentStep = steps[stepIndex];

  const stepLabel = (s: (typeof steps)[number]) => {
    if (s === 'availability') return t('stepAvailability');
    if (s === 'ageBand') return t('stepAgeBand');
    return t('stepInterview');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Progress indicator */}
      {steps.length > 1 && (
        <ol className="flex items-center gap-3" aria-label={t('stepsLabel')}>
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span
                aria-current={i === stepIndex ? 'step' : undefined}
                aria-label={`${t('stepNumber', { n: i + 1 })}: ${stepLabel(s)}${i < stepIndex ? ` (${t('stepDone')})` : ''}`}
                className={[
                  'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                  i < stepIndex
                    ? 'bg-green-500 text-white'
                    : i === stepIndex
                      ? 'bg-(--ssz-primary) text-white'
                      : 'bg-border text-(--ssz-text-muted)',
                ].join(' ')}
              >
                {i < stepIndex ? '✓' : i + 1}
              </span>
              <span
                className={[
                  'text-sm',
                  i === stepIndex
                    ? 'font-medium text-(--ssz-text-primary)'
                    : 'text-(--ssz-text-muted)',
                ].join(' ')}
                aria-hidden="true"
              >
                {stepLabel(s)}
              </span>
              {i < steps.length - 1 && (
                <span className="mx-1 text-(--ssz-text-muted)" aria-hidden="true">›</span>
              )}
            </li>
          ))}
        </ol>
      )}

      {/* Step content — tabIndex=-1 so focus() works without showing an outline */}
      <div ref={stepContentRef} tabIndex={-1} className="outline-none">
      {currentStep === 'availability' && (
        <AvailabilityStep
          membershipId={membership.id}
          schoolId={membership.schoolId ?? ''}
          onComplete={advanceOrFinish}
        />
      )}

      {currentStep === 'ageBand' && (
        <AgeBandStep
          membershipId={membership.id}
          schoolId={membership.schoolId ?? ''}
          offeredAgeBands={settings.ageBands.values}
          onComplete={advanceOrFinish}
        />
      )}

      {currentStep === 'interview' && (
        <InterviewBookingStep
          membershipId={membership.id}
          schoolId={membership.schoolId ?? ''}
          onComplete={advanceOrFinish}
        />
      )}
      </div>
    </div>
  );
}
