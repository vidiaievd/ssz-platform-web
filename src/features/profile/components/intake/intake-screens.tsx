'use client';

import { useLocale, useTranslations } from 'next-intl';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LOCALE_LABELS, LOCALES } from '@/lib/i18n/config';
import {
  DAILY_GOAL_OPTIONS,
  examsFor,
  INTAKE_LEVELS,
  INTAKE_LIMITS,
  LEARNER_GOALS,
  LEARNER_INTERESTS,
  OWN_INTEREST,
  WORK_FIELDS,
  type IntakeLevel,
} from '@/lib/contracts/enums/learner-intake';
import { LanguageCombobox } from '../onboarding/language-combobox';
import {
  DISPLAY_NAME_MAX,
  newDraftLanguage,
  suggestedNativeLanguage,
  toggleGoal,
  toggleInterest,
  withInterestNote,
} from '../../lib/intake-rules';
import type { StudentIntakeGoal } from '../../types/intake';
import type { DraftLanguage, IntakeProblem, StudentIntakeDraft } from '../../lib/intake-rules';
import { ChoiceCard, Chip } from './choice';

type Patch = (change: Partial<StudentIntakeDraft>) => void;

/** A language's name in the reader's language (`nb` → «норвежский букмол» on a Russian page). */
export function useLanguageName() {
  const locale = useLocale();
  return (code: string): string => {
    try {
      return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code;
    } catch {
      return code;
    }
  };
}

function useProblemText() {
  const t = useTranslations('Onboarding.intake.problem');
  return (problem: IntakeProblem | null, field: string): string | undefined =>
    problem && problem.field === field ? t(problem.code) : undefined;
}

/* ── Screen 1 · about you ─────────────────────────────── */

export function AboutScreen({ draft, patch, problem }: { draft: StudentIntakeDraft; patch: Patch; problem: IntakeProblem | null }) {
  const t = useTranslations('Onboarding.intake.about');
  const problemText = useProblemText();

  function setExplanationLanguage(code: string) {
    // The native language follows the explanations until the learner sets it apart.
    const followed = draft.nativeLanguage === suggestedNativeLanguage(draft.explanationLanguage);
    patch({ explanationLanguage: code, ...(followed && { nativeLanguage: suggestedNativeLanguage(code) }) });
  }

  return (
    <div className="space-y-5">
      <Field label={t('displayName')} htmlFor="intake-name" error={problemText(problem, 'displayName')} required>
        <Input
          id="intake-name"
          autoComplete="given-name"
          maxLength={DISPLAY_NAME_MAX}
          placeholder={t('displayNamePlaceholder')}
          value={draft.displayName}
          onChange={(e) => patch({ displayName: e.target.value })}
          hasError={problem?.field === 'displayName'}
        />
      </Field>

      <Field label={t('uiLocale')} htmlFor="intake-ui-locale" required>
        <Select value={draft.uiLocale} onValueChange={(uiLocale) => patch({ uiLocale })}>
          <SelectTrigger id="intake-ui-locale" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map((locale) => (
              <SelectItem key={locale} value={locale}>
                {LOCALE_LABELS[locale]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field
        label={t('explanationLanguage')}
        htmlFor="intake-explanation"
        hint={t('explanationHint')}
        error={problemText(problem, 'explanationLanguage')}
        required
      >
        <LanguageCombobox
          id="intake-explanation"
          value={draft.explanationLanguage}
          onChange={setExplanationLanguage}
          placeholder={t('languagePlaceholder')}
        />
      </Field>

      <Field
        label={t('nativeLanguage')}
        htmlFor="intake-native"
        hint={t('nativeHint')}
        error={problemText(problem, 'nativeLanguage')}
        required
      >
        <LanguageCombobox
          id="intake-native"
          value={draft.nativeLanguage}
          onChange={(nativeLanguage) => patch({ nativeLanguage })}
          placeholder={t('languagePlaceholder')}
        />
      </Field>
    </div>
  );
}

/* ── Screen 2 · what you learn ────────────────────────── */

export function LanguagesScreen({
  draft,
  patch,
  problem,
  catalog,
}: {
  draft: StudentIntakeDraft;
  patch: Patch;
  problem: IntakeProblem | null;
  /** Languages with a published public course; `null` — the catalogue could not be read. */
  catalog: string[] | null;
}) {
  const t = useTranslations('Onboarding.intake.languages');
  const tProblem = useTranslations('Onboarding.intake.problem');
  const nameOf = useLanguageName();
  const chosen = draft.languages.map((l) => l.code);
  // A saved language whose course has gone stays offered — unticking it is the learner's call.
  const offered = [...(catalog ?? []), ...chosen.filter((c) => !(catalog ?? []).includes(c))];

  function toggle(code: string) {
    if (chosen.includes(code)) {
      patch({ languages: draft.languages.filter((l) => l.code !== code) });
    } else {
      patch({
        languages: [...draft.languages, newDraftLanguage(code)],
        languagesOfInterest: draft.languagesOfInterest.filter((c) => c !== code),
      });
    }
  }

  const interestExcluded = [...chosen, ...draft.languagesOfInterest, ...(catalog ?? [])];

  return (
    <div className="space-y-6">
      <div role="group" aria-label={t('studyLabel')} className="space-y-2">
        {offered.map((code) => (
          <ChoiceCard
            key={code}
            role="checkbox"
            selected={chosen.includes(code)}
            onSelect={() => toggle(code)}
            title={nameOf(code)}
          />
        ))}
        {catalog === null && (
          // The catalogue is down: any language may be studied rather than nobody getting past this screen.
          <div className="space-y-2">
            <p className="text-sm text-(--ssz-text-muted)">{t('catalogUnavailable')}</p>
            <LanguageCombobox
              value=""
              onChange={(code) => code && toggle(code)}
              placeholder={t('pickLanguage')}
              exclude={chosen}
            />
          </div>
        )}
        {problem?.field === 'languages' && <p className="text-xs text-error">{tProblem(problem.code)}</p>}
      </div>

      <div className="space-y-2 border-t border-(--ssz-border-base) pt-5">
        <p className="text-sm font-medium text-(--ssz-text-primary)">{t('otherTitle')}</p>
        <p className="text-sm text-(--ssz-text-secondary)">{t('otherHint')}</p>
        {draft.languagesOfInterest.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {draft.languagesOfInterest.map((code) => (
              <li
                key={code}
                className="flex items-center gap-1 rounded-full border border-(--ssz-border-base) py-1 pl-3 pr-1 text-sm"
              >
                {nameOf(code)}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  aria-label={t('removeOther', { language: nameOf(code) })}
                  onClick={() => patch({ languagesOfInterest: draft.languagesOfInterest.filter((c) => c !== code) })}
                >
                  <X className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {draft.languagesOfInterest.length < 10 && (
          <LanguageCombobox
            value=""
            onChange={(code) => code && patch({ languagesOfInterest: [...draft.languagesOfInterest, code] })}
            placeholder={t('addOther')}
            exclude={interestExcluded}
          />
        )}
      </div>
    </div>
  );
}

/* ── Screen 3 · level, per language ───────────────────── */

export function LevelScreen({
  language,
  onChange,
  problem,
}: {
  language: DraftLanguage;
  onChange: (level: IntakeLevel | null) => void;
  problem: IntakeProblem | null;
}) {
  const t = useTranslations('Onboarding.intake.level');
  const tProblem = useTranslations('Onboarding.intake.problem');

  return (
    <div role="radiogroup" aria-label={t('label')} className="space-y-2">
      {INTAKE_LEVELS.map((level) => (
        <ChoiceCard
          key={level}
          selected={language.level === level}
          onSelect={() => onChange(level)}
          title={t(`options.${level}.title`)}
          description={t(`options.${level}.description`)}
        />
      ))}
      <ChoiceCard
        selected={language.level === null}
        onSelect={() => onChange(null)}
        title={t('unknown.title')}
        description={t('unknown.description')}
      />
      {problem && <p className="text-xs text-error">{tProblem(problem.code)}</p>}
    </div>
  );
}

/* ── Screen 4 · why, per language ─────────────────────── */

/**
 * Several goals may be chosen (plan 91, П-22): the first chosen is the main one and carries the mark;
 * taking it out makes the next one main. Each goal that needs a detail (exam, work) asks its own.
 */
export function GoalScreen({
  language,
  onChange,
  problem,
}: {
  language: DraftLanguage;
  onChange: (change: Partial<DraftLanguage>) => void;
  problem: IntakeProblem | null;
}) {
  const t = useTranslations('Onboarding.intake.goal');
  const tProblem = useTranslations('Onboarding.intake.problem');
  const problemAt = (suffix: string) => (problem && problem.field.endsWith(suffix) ? tProblem(problem.code) : undefined);
  const today = new Date().toISOString().slice(0, 10);
  const goals = language.goals;

  function patchGoal(index: number, change: Partial<StudentIntakeGoal>) {
    onChange({ goals: goals.map((g, i) => (i === index ? { ...g, ...change } : g)) });
  }

  return (
    <div className="space-y-6">
      <div role="group" aria-label={t('label')} className="space-y-2">
        {LEARNER_GOALS.map((goal) => (
          <ChoiceCard
            key={goal}
            role="checkbox"
            selected={goals.some((g) => g.goal === goal)}
            onSelect={() => onChange({ goals: toggleGoal(goals, goal) })}
            title={t(`options.${goal}`)}
            badge={goals[0]?.goal === goal && goals.length > 1 ? t('main') : undefined}
          />
        ))}
        {problemAt('.goals') && <p className="text-xs text-error">{problemAt('.goals')}</p>}
      </div>

      {goals.map((chosen, index) => {
        const details: readonly string[] =
          chosen.goal === 'exam' ? examsFor(language.code) : chosen.goal === 'work' ? WORK_FIELDS : [];
        if (details.length === 0) return null;
        const detailKey = chosen.goal === 'exam' ? 'exams' : 'fields';
        const at = `.goals[${index}]`;
        const noteId = `intake-goal-note-${chosen.goal}`;
        return (
          <div key={chosen.goal} className="space-y-2">
            <p className="text-sm font-medium text-(--ssz-text-primary)">{t(`${detailKey}.label`)}</p>
            <div role="radiogroup" aria-label={t(`${detailKey}.label`)} className="flex flex-wrap gap-2">
              {details.map((detail) => (
                <Chip
                  key={detail}
                  role="radio"
                  selected={chosen.goalDetail === detail}
                  onToggle={() => patchGoal(index, { goalDetail: detail, goalNote: detail === 'other' ? chosen.goalNote : null })}
                  // Codes come from @ssz/contracts; every one is worded in all four locales.
                  label={t(`${detailKey}.options.${detail}` as `exams.options.other`)}
                />
              ))}
            </div>
            {problemAt(`${at}.goalDetail`) && <p className="text-xs text-error">{problemAt(`${at}.goalDetail`)}</p>}
            {chosen.goalDetail === 'other' && (
              <Field htmlFor={noteId} error={problemAt(`${at}.goalNote`)}>
                <Input
                  id={noteId}
                  maxLength={INTAKE_LIMITS.goalNote}
                  placeholder={t(`${detailKey}.otherPlaceholder`)}
                  value={chosen.goalNote ?? ''}
                  onChange={(e) => patchGoal(index, { goalNote: e.target.value })}
                  hasError={!!problemAt(`${at}.goalNote`)}
                />
              </Field>
            )}
          </div>
        );
      })}

      <Field label={t('deadline.label')} htmlFor="intake-deadline" hint={t('deadline.hint')} error={problemAt('.deadline')}>
        <div className="flex items-center gap-2">
          <Input
            id="intake-deadline"
            type="date"
            min={today}
            className="max-w-48"
            value={language.deadline ?? ''}
            onChange={(e) => onChange({ deadline: e.target.value || null })}
          />
          {language.deadline && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ deadline: null })}>
              {t('deadline.clear')}
            </Button>
          )}
        </div>
      </Field>
    </div>
  );
}

/* ── Screen 5 · interests ─────────────────────────────── */

/**
 * The first three chosen topics are main, the rest «also interesting» (plan 91, П-22б) — no limit.
 * The own topic takes its place in the order when typed. Main chips are filled, extra ones outlined.
 */
export function InterestsScreen({ draft, patch, problem }: { draft: StudentIntakeDraft; patch: Patch; problem: IntakeProblem | null }) {
  const t = useTranslations('Onboarding.intake.interests');
  const tProblem = useTranslations('Onboarding.intake.problem');
  const order = draft.interestNote.trim() ? draft.interestOrder : draft.interestOrder.filter((i) => i !== OWN_INTEREST);
  const rank = (interest: string) => order.indexOf(interest);
  const main = Math.min(order.length, INTAKE_LIMITS.mainInterests);
  const ownIsExtra = rank(OWN_INTEREST) >= INTAKE_LIMITS.mainInterests;

  return (
    <div className="space-y-5">
      <p className="text-sm text-(--ssz-text-muted)" aria-live="polite">
        {t('counter', { used: main, max: INTAKE_LIMITS.mainInterests })}
        {order.length > INTAKE_LIMITS.mainInterests && ` · ${t('extraCounter', { count: order.length - INTAKE_LIMITS.mainInterests })}`}
      </p>
      <div role="group" aria-label={t('label')} className="flex flex-wrap gap-2">
        {LEARNER_INTERESTS.map((interest) => (
          <Chip
            key={interest}
            selected={rank(interest) >= 0}
            secondary={rank(interest) >= INTAKE_LIMITS.mainInterests}
            onToggle={() => patch({ interestOrder: toggleInterest(draft.interestOrder, interest) })}
            label={t(`options.${interest}`)}
          />
        ))}
      </div>
      <Field
        label={t('own')}
        htmlFor="intake-interest-note"
        hint={draft.interestNote.trim() ? (ownIsExtra ? t('ownExtra') : t('ownMain')) : undefined}
        error={problem?.field === 'interestNote' ? tProblem(problem.code) : undefined}
      >
        <Input
          id="intake-interest-note"
          maxLength={INTAKE_LIMITS.interestNote}
          placeholder={t('ownPlaceholder')}
          value={draft.interestNote}
          onChange={(e) =>
            patch({ interestNote: e.target.value, interestOrder: withInterestNote(draft.interestOrder, e.target.value) })
          }
        />
      </Field>
      {problem && (problem.field === 'interests' || problem.field === 'extraInterests') && (
        <p className="text-xs text-error">{tProblem(problem.code)}</p>
      )}
    </div>
  );
}

/* ── Screen 6 · rhythm ────────────────────────────────── */

export function RhythmScreen({ draft, patch, problem }: { draft: StudentIntakeDraft; patch: Patch; problem: IntakeProblem | null }) {
  const t = useTranslations('Onboarding.intake.rhythm');
  const tProblem = useTranslations('Onboarding.intake.problem');
  // A value set elsewhere (VoxOrd offers 15) stays on offer instead of being silently replaced.
  const options: number[] = [...DAILY_GOAL_OPTIONS];
  if (draft.dailyGoalMin !== null && !options.includes(draft.dailyGoalMin)) {
    options.push(draft.dailyGoalMin);
    options.sort((a, b) => a - b);
  }
  const last = DAILY_GOAL_OPTIONS[DAILY_GOAL_OPTIONS.length - 1];

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label={t('label')} className="flex flex-wrap gap-2">
        {options.map((minutes) => (
          <Chip
            key={minutes}
            role="radio"
            selected={draft.dailyGoalMin === minutes}
            onToggle={() => patch({ dailyGoalMin: minutes })}
            label={minutes === last ? t('optionPlus', { minutes }) : t('option', { minutes })}
          />
        ))}
      </div>
      <p className="text-sm text-(--ssz-text-muted)">{t('hint')}</p>
      {problem && <p className="text-xs text-error">{tProblem(problem.code)}</p>}
    </div>
  );
}
