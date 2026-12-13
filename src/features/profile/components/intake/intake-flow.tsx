'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { PartyPopper } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Link, useRouter } from '@/lib/i18n/navigation';
import { track } from '@/lib/analytics/track';
import { submitIntakeAction } from '../../actions/submit-intake';
import {
  aboutProblem,
  goalProblem,
  interestsProblem,
  intakeProblem,
  interestsOfDraft,
  toIntakeInput,
  type DraftLanguage,
  type IntakeProblem,
  type StudentIntakeDraft,
} from '../../lib/intake-rules';
import { useIntakeDraftStore } from '../../stores/intake-draft-store';
import {
  AboutScreen,
  GoalScreen,
  InterestsScreen,
  LanguagesScreen,
  LevelScreen,
  RhythmScreen,
  useLanguageName,
} from './intake-screens';

export type IntakeStep =
  | { kind: 'about' }
  | { kind: 'languages' }
  | { kind: 'level'; index: number }
  | { kind: 'goal'; index: number }
  | { kind: 'interests' }
  | { kind: 'rhythm' }
  | { kind: 'done' };

/**
 * The screens in order (plan 97, §4): level and goal are asked once per studied language, one
 * language after the other; «done» closes the first onboarding only.
 */
export function intakeSteps(languages: number, mode: 'onboarding' | 'edit'): IntakeStep[] {
  const perLanguage = Array.from({ length: languages }, (_, index) => [
    { kind: 'level', index } as const,
    { kind: 'goal', index } as const,
  ]).flat();
  return [
    { kind: 'about' },
    { kind: 'languages' },
    ...perLanguage,
    { kind: 'interests' },
    { kind: 'rhythm' },
    ...(mode === 'onboarding' ? [{ kind: 'done' } as const] : []),
  ];
}

/** Why the learner cannot leave this screen with «Next»; `null` — they can. */
function stepProblem(step: IntakeStep, draft: StudentIntakeDraft): IntakeProblem | null {
  switch (step.kind) {
    case 'about':
      return aboutProblem(draft);
    case 'languages':
      return draft.languages.length === 0 ? { code: 'LANGUAGES_REQUIRED', field: 'languages' } : null;
    case 'level': {
      const language = draft.languages[step.index];
      return language && language.level === undefined
        ? { code: 'LEVEL_REQUIRED', field: `languages[${step.index}].level` }
        : null;
    }
    case 'goal': {
      const language = draft.languages[step.index];
      return language ? goalProblem(language, step.index) : null;
    }
    case 'interests':
      return interestsProblem(interestsOfDraft(draft));
    case 'rhythm':
      return draft.dailyGoalMin === null ? { code: 'DAILY_GOAL_REQUIRED', field: 'dailyGoalMin' } : null;
    default:
      return null;
  }
}

type Props = {
  mode: 'onboarding' | 'edit';
  userId: string;
  /** Built from the saved questionnaire (empty on the first onboarding). */
  initialDraft: StudentIntakeDraft;
  /** Languages with a published public course; `null` — the catalogue could not be read. */
  catalog: string[] | null;
  /** The browser's zone is sent along when the profile still has the service default. */
  savedTimezone?: string | null;
  /** An invitation accepted once the questionnaire is saved (`/onboarding/student?token=`). */
  inviteToken?: string;
};

export function IntakeFlow({ mode, userId, initialDraft, catalog, savedTimezone, inviteToken }: Props) {
  const t = useTranslations('Onboarding.intake');
  const router = useRouter();
  const nameOf = useLanguageName();
  const saveDraft = useIntakeDraftStore((s) => s.save);
  const clearDraft = useIntakeDraftStore((s) => s.clear);
  // The onboarding page renders this on the client only (`student-onboarding.tsx`), so the stored
  // draft can be read at once without a server/client mismatch.
  const [resumable] = useState(() => {
    const stored = useIntakeDraftStore.getState();
    return mode === 'onboarding' && stored.userId === userId && stored.draft ? stored : null;
  });
  const [draft, setDraft] = useState<StudentIntakeDraft>(resumable?.draft ?? initialDraft);
  const [stepIndex, setStepIndex] = useState(resumable?.stepIndex ?? 0);
  const [problem, setProblem] = useState<IntakeProblem | null>(null);
  const [isSaving, startSaving] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const steps = useMemo(() => intakeSteps(draft.languages.length, mode), [draft.languages.length, mode]);
  const step = steps[Math.min(stepIndex, steps.length - 1)]!;
  const questionCount = mode === 'onboarding' ? steps.length - 1 : steps.length;

  useEffect(() => {
    if (mode === 'onboarding') track({ name: 'onboarding_started', role: 'student' });
  }, [mode]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [stepIndex]);

  // The draft survives a reload until the one save at the end (onboarding only).
  useEffect(() => {
    if (mode === 'onboarding' && step.kind !== 'done') saveDraft(userId, draft, stepIndex);
  }, [mode, userId, draft, stepIndex, step.kind, saveDraft]);

  function patch(change: Partial<StudentIntakeDraft>) {
    setDraft((d) => ({ ...d, ...change }));
    setProblem(null);
  }

  function patchLanguage(index: number, change: Partial<DraftLanguage>) {
    setDraft((d) => ({ ...d, languages: d.languages.map((l, i) => (i === index ? { ...l, ...change } : l)) }));
    setProblem(null);
  }

  function back() {
    setProblem(null);
    setStepIndex((i) => Math.max(0, i - 1));
  }

  function next() {
    const found = stepProblem(step, draft);
    if (found) {
      setProblem(found);
      return;
    }
    track({ name: 'onboarding_step_completed', step: step.kind });
    if (step.kind === 'rhythm') {
      save();
      return;
    }
    setStepIndex((i) => i + 1);
  }

  /** «Later» on an optional screen: leave it as it is and go on. */
  function later() {
    setProblem(null);
    setStepIndex((i) => i + 1);
  }

  function save() {
    const input = toIntakeInput(draft);
    const found = intakeProblem(input);
    if (found) {
      // A rule broken on a screen already passed (a draft from an older version) — go back to it.
      const at = steps.findIndex((s) => stepProblem(s, draft) !== null);
      if (at >= 0) setStepIndex(at);
      setProblem(found);
      return;
    }
    const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const timezone = (!savedTimezone || savedTimezone === 'UTC') && browserZone ? browserZone : undefined;
    startSaving(async () => {
      const result = await submitIntakeAction(input, { timezone, inviteToken });
      if (!result.ok) {
        toast.error(t('saveFailed'));
        return;
      }
      if (mode === 'onboarding') {
        clearDraft();
        track({ name: 'onboarding_finished', role: 'student' });
        setStepIndex(steps.length - 1);
      } else {
        toast.success(t('saved'));
        router.refresh();
      }
    });
  }

  if (step.kind === 'done') {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <PartyPopper className="size-10 text-(--ssz-color-primary-600)" aria-hidden />
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-(--ssz-text-primary) focus:outline-none">
          {t('done.title', { name: draft.displayName.trim() })}
        </h1>
        <p className="max-w-sm text-(--ssz-text-secondary)">{t('done.body')}</p>
        <Button asChild>
          {/* Until the home screen after onboarding is decided (plan 97, Q5). */}
          <Link href="/student/home">{t('done.cta')}</Link>
        </Button>
      </div>
    );
  }

  const language = step.kind === 'level' || step.kind === 'goal' ? draft.languages[step.index] : undefined;
  const title =
    step.kind === 'level' || step.kind === 'goal'
      ? t(`${step.kind}.title`, { language: nameOf(language?.code ?? '') })
      : t(`${step.kind}.title`);
  const optional = step.kind === 'interests';
  const nothingChosen = draft.interestOrder.length === 0 && !draft.interestNote.trim();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-(--ssz-text-muted)">
          {t('progress', { current: stepIndex + 1, total: questionCount })}
        </p>
        <div className="h-1 overflow-hidden rounded-full bg-(--ssz-bg-subtle)" aria-hidden>
          <div
            className="h-full bg-(--ssz-color-primary-600) transition-[width]"
            style={{ width: `${((stepIndex + 1) / questionCount) * 100}%` }}
          />
        </div>
        <h1 ref={headingRef} tabIndex={-1} className="pt-2 text-2xl font-semibold text-(--ssz-text-primary) focus:outline-none">
          {title}
        </h1>
        <p className="text-(--ssz-text-secondary)">{t(`${step.kind}.subtitle`)}</p>
      </div>

      {step.kind === 'about' && <AboutScreen draft={draft} patch={patch} problem={problem} />}
      {step.kind === 'languages' && <LanguagesScreen draft={draft} patch={patch} problem={problem} catalog={catalog} />}
      {step.kind === 'level' && language && (
        <LevelScreen language={language} onChange={(level) => patchLanguage(step.index, { level })} problem={problem} />
      )}
      {step.kind === 'goal' && language && (
        <GoalScreen language={language} onChange={(change) => patchLanguage(step.index, change)} problem={problem} />
      )}
      {step.kind === 'interests' && <InterestsScreen draft={draft} patch={patch} problem={problem} />}
      {step.kind === 'rhythm' && <RhythmScreen draft={draft} patch={patch} problem={problem} />}

      <div className="flex items-center justify-between gap-2 pt-2">
        {stepIndex > 0 ? (
          <Button type="button" variant="ghost" onClick={back} disabled={isSaving}>
            {t('back')}
          </Button>
        ) : (
          <span />
        )}
        {optional && nothingChosen ? (
          // Nothing to keep: one press moves on, no dialog (plan 97, rule 5).
          <Button type="button" variant="outline" onClick={later}>
            {t('later')}
          </Button>
        ) : (
          <Button type="button" onClick={next} loading={isSaving}>
            {step.kind === 'rhythm' ? (mode === 'onboarding' ? t('finish') : t('save')) : t('next')}
          </Button>
        )}
      </div>
    </div>
  );
}
