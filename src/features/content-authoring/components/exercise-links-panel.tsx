'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';

import { useExerciseTexts, useSetTextLink } from '../api/use-exercise-links';
import {
  useAttachExerciseToRule,
  useDetachExerciseFromRule,
  useExerciseRuleLinks,
  useSetRulePoolWeight,
} from '../api/use-exercise-rule-pool';
import type { LevelGrammarRule, LevelText } from '../lib/level-grammar-rules';
import { EditorCard } from './editor-card';

/**
 * How often the review queue should pick this exercise for the rule, in words rather than
 * in numbers: the scale content-service accepts runs to 100, and a teacher choosing "×37"
 * is a teacher who has been handed a dial with no marks on it.
 */
const WEIGHTS = [
  { value: 0.5, name: 'rare' },
  { value: 1, name: 'normal' },
  { value: 2, name: 'often' },
] as const;

/**
 * «What is this exercise for» — the texts and rules it is written to (plan 101, step 40).
 *
 * One panel under every constructor. Neither link is required and both may be there at
 * once. Nothing is stored in the exercise document: a rule link is the rule's pool, a text
 * link is a relation of the lesson, so each saves on its own.
 */
export function ExerciseLinksPanel({
  exerciseId,
  rules,
  texts,
}: {
  exerciseId: string;
  /** The rules and texts of this Leksjon, from the tree the editor route already loaded. */
  rules: LevelGrammarRule[];
  texts: LevelText[];
}) {
  const t = useTranslations('Authoring.links');
  const [adding, setAdding] = useState(false);

  const ruleLinks = useExerciseRuleLinks(exerciseId);
  const textLinks = useExerciseTexts(exerciseId);
  const attach = useAttachExerciseToRule(exerciseId);
  const detach = useDetachExerciseFromRule(exerciseId);
  const setWeight = useSetRulePoolWeight(exerciseId);
  const setText = useSetTextLink();

  const onError = () => toast.error(t('saveFailed'));
  const linkedRules = ruleLinks.data ?? [];
  const linkedTexts = textLinks.data ?? [];
  const freeRules = rules.filter((rule) => !linkedRules.some((link) => link.ruleId === rule.id));
  const freeTexts = texts.filter((text) => !linkedTexts.some((link) => link.lessonId === text.id));
  const busy = attach.isPending || setText.isPending;

  return (
    <EditorCard title={t('title')}>
      <p className="mb-3 text-xs text-muted-foreground">{t('lede')}</p>

      {ruleLinks.isError || textLinks.isError ? (
        <p className="rounded-md border border-border px-3 py-2 text-xs text-error" role="status">
          {t('loadFailed')}
        </p>
      ) : ruleLinks.isLoading || textLinks.isLoading ? (
        <p className="text-xs text-muted-foreground">{t('loading')}</p>
      ) : (
        <div className="flex flex-col items-start gap-2">
          {linkedTexts.length === 0 && linkedRules.length === 0 ? (
            <p className="w-full rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
              {t('none')}
            </p>
          ) : (
            <ul className="flex w-full flex-col gap-2">
              {linkedTexts.map((link) => (
                <LinkRow
                  key={`text:${link.lessonId}`}
                  tag={t('text')}
                  title={link.title}
                  removeLabel={t('detach', { title: link.title })}
                  onRemove={() =>
                    setText.mutate(
                      { lessonId: link.lessonId, exerciseId, linked: false },
                      { onError },
                    )
                  }
                />
              ))}
              {linkedRules.map((link) => (
                <LinkRow
                  key={`rule:${link.ruleId}`}
                  tag={t('rule')}
                  title={link.title}
                  removeLabel={t('detach', { title: link.title })}
                  onRemove={() => detach.mutate({ ruleId: link.ruleId }, { onError })}
                >
                  <Segmented
                    size="sm"
                    aria-label={t('weightLabel', { rule: link.title })}
                    value={String(nearestWeight(link.weight))}
                    onValueChange={(value) =>
                      setWeight.mutate(
                        { ruleId: link.ruleId, weight: Number(value) },
                        { onError },
                      )
                    }
                    options={WEIGHTS.map((step) => ({
                      value: String(step.value),
                      label: t(`weight.${step.name}` as 'weight.normal'),
                    }))}
                  />
                </LinkRow>
              ))}
            </ul>
          )}

          {linkedRules.length > 0 ? (
            <p className="text-xs text-muted-foreground">{t('ruleHint')}</p>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={adding}
            onClick={() => setAdding((open) => !open)}
          >
            <Plus className="mr-1.5 size-3.5" aria-hidden />
            {t('add')}
          </Button>

          {adding ? (
            freeTexts.length === 0 && freeRules.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('nothingToAdd')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {freeTexts.map((text) => (
                  <Candidate
                    key={`text:${text.id}`}
                    tag={t('text')}
                    title={text.title}
                    disabled={busy}
                    onClick={() => {
                      setAdding(false);
                      setText.mutate(
                        { lessonId: text.id, exerciseId, linked: true },
                        { onError },
                      );
                    }}
                  />
                ))}
                {freeRules.map((rule) => (
                  <Candidate
                    key={`rule:${rule.id}`}
                    tag={t('rule')}
                    title={rule.title}
                    disabled={busy}
                    onClick={() => {
                      setAdding(false);
                      attach.mutate({ ruleId: rule.id }, { onError });
                    }}
                  />
                ))}
              </ul>
            )
          ) : null}
        </div>
      )}
    </EditorCard>
  );
}

function LinkRow({
  tag,
  title,
  removeLabel,
  onRemove,
  children,
}: {
  tag: string;
  title: string;
  removeLabel: string;
  onRemove: () => void;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3">
      <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
        {tag}
      </span>
      <span className="min-w-40 flex-1 text-sm font-medium">{title}</span>
      {children}
      <button
        type="button"
        aria-label={removeLabel}
        title={removeLabel}
        onClick={onRemove}
        className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-[var(--ssz-bg-subtle)]"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </li>
  );
}

function Candidate({
  tag,
  title,
  disabled,
  onClick,
}: {
  tag: string;
  title: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick}>
        <Plus className="size-3.5" aria-hidden />
        {title}
        <span className="text-[11px] text-muted-foreground">{tag}</span>
      </Button>
    </li>
  );
}

/** The stored weight can be any number in 0.01–100; the control shows the rung nearest it. */
function nearestWeight(weight: number): number {
  return WEIGHTS.reduce((closest, step) =>
    Math.abs(step.value - weight) < Math.abs(closest.value - weight) ? step : closest,
  ).value;
}
