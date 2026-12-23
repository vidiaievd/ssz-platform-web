'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Container } from '@/features/content/types';
import type { MaterialKind } from '@/lib/content/lesson-types';

import {
  GRAMMAR_TOPICS,
  grammarEditorFormSchema,
  type GrammarEditorFormValues,
  type GrammarRuleTopic,
} from '../schemas/grammar';
import { updateGrammarRuleAction, saveGrammarExplanationAction } from '../actions/grammar';
import {
  useAuthoringGrammarExplanations,
  useAuthoringGrammarRule,
  useAuthoringGrammarRules,
} from '../api/use-authoring-grammar';
import { useGrammarCatalog } from '../api/use-grammar-catalog';
import { useRuleExamination } from '../api/use-rule-examination';
import { useExplanationLanguageOptions } from '../hooks/use-language-options';
import type { LevelExercise } from '../lib/level-grammar-rules';
import { NewExerciseButton } from './new-exercise-button';
import { RuleExercisesCard } from './rule-exercises-card';
import { authoringKeys } from '../api/keys';
import { useUnsavedChanges } from '../hooks/use-unsaved-changes';
import { LessonEditorShell } from './lesson-editor-shell';
import { useSaveScopeText } from './save-scope';
import { EditorCard } from './editor-card';
import { GrammarLessonPreview } from './grammar-lesson-preview';
import { GrammarAtomsPanel } from './grammar-atoms-panel';
import { useErrorMessage } from '@/lib/errors/use-error-message';

interface GrammarEditorPaneProps {
  kind: MaterialKind;
  ruleId: string;
  ruleTitle: string | null;
  state: 'draft' | 'published' | null;
  /** Whether students can open this material right now — see `SaveScopeContext`. */
  isLive: boolean | null;
  container: Container;
  publishSlot: ReactNode;
  /** The exercises of this Leksjon and of the course, for the rule's own list. */
  levelExercises?: LevelExercise[];
  courseExercises?: LevelExercise[];
}

export function GrammarEditorPane({
  kind,
  ruleId,
  ruleTitle,
  state,
  isLive,
  container,
  publishSlot,
  levelExercises = [],
  courseExercises = [],
}: GrammarEditorPaneProps) {
  const t = useTranslations('Authoring');
  const saveScope = useSaveScopeText(isLive);
  const tErrors = useErrorMessage();
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const [localExplanationId, setLocalExplanationId] = useState<string | null>(null);

  const { data: explanations, isLoading } = useAuthoringGrammarExplanations(ruleId);
  // Where an atom can be moved to: splitting this rule means creating another one in the
  // same course and carrying part of its atoms across.
  const { data: courseRules = [] } = useAuthoringGrammarRules(container.id);
  const { data: rule } = useAuthoringGrammarRule(ruleId);
  const catalog = useGrammarCatalog(container.targetLanguage);
  const { atoms, countOf, counted } = useRuleExamination(ruleId);
  const { options: languageOptions, defaultCode } = useExplanationLanguageOptions();
  const baseLanguage = container.baseLanguage || defaultCode;
  const [chosenTopic, setChosenTopic] = useState<GrammarRuleTopic | null>(null);
  const defaultExplanation = explanations?.[0];

  // A rule nobody has filed takes the topic of its first catalogue atom (К-12).
  const firstKey = atoms.find((atom) => atom.catalogAtomId)?.catalogAtomId;
  const suggested = catalog.data?.topics
    .find((topic) => topic.atoms.some((atom) => atom.atomId === firstKey))
    ?.category.toLowerCase();
  const asTopic = (value: string | undefined) =>
    GRAMMAR_TOPICS.find((topic) => topic === value?.toLowerCase());
  const storedTopic = asTopic(rule?.topic);
  const filed = chosenTopic ?? (storedTopic !== 'other' ? storedTopic : undefined);
  const isSuggested = !filed && asTopic(suggested) !== undefined;
  const topic = filed ?? asTopic(suggested) ?? 'other';
  const explanationId = localExplanationId ?? defaultExplanation?.id ?? null;

  const {
    register,
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<GrammarEditorFormValues>({
    resolver: zodResolver(grammarEditorFormSchema),
    defaultValues: {
      ruleTitle: ruleTitle ?? '',
      languageCode: baseLanguage,
      explanationTitle: '',
      body: '',
      examples: [],
    },
    values: defaultExplanation
      ? {
          ruleTitle: ruleTitle ?? '',
          languageCode: defaultExplanation.languageCode,
          explanationTitle: defaultExplanation.title,
          body: defaultExplanation.body,
          examples: (defaultExplanation.examples ?? []).map((text) => ({ text })),
        }
      : undefined,
  });

  const {
    fields: exampleFields,
    append: appendExample,
    remove: removeExample,
  } = useFieldArray({ control, name: 'examples' });

  const ruleTitleValue = useWatch({ control, name: 'ruleTitle' });
  const bodyValue = useWatch({ control, name: 'body' });
  const examplesValue = useWatch({ control, name: 'examples' });
  const languageValue = useWatch({ control, name: 'languageCode' });

  async function saveAll(data: GrammarEditorFormValues) {
    const r1 = await updateGrammarRuleAction(ruleId, container.id, {
      title: data.ruleTitle,
      // Until the rule is read its topic is unknown, and must not be overwritten.
      ...(rule && { topic }),
    });
    if (!r1.ok) return r1;

    const r2 = await saveGrammarExplanationAction(
      ruleId,
      explanationId,
      container.id,
      container.difficultyLevel,
      {
        languageCode: data.languageCode,
        title: data.explanationTitle,
        body: data.body,
        examples: data.examples,
      },
    );
    if (!r2.ok) return r2;
    if (r2.value?.explanationId) setLocalExplanationId(r2.value.explanationId);

    await queryClient.invalidateQueries({ queryKey: authoringKeys.grammarRules(container.id) });
    await queryClient.invalidateQueries({ queryKey: authoringKeys.grammarRule(ruleId) });
    await queryClient.invalidateQueries({ queryKey: authoringKeys.grammarExplanations(ruleId) });
    return r2;
  }

  const unsaved = useUnsavedChanges();

  return (
    <LessonEditorShell
      kind={kind}
      title={ruleTitleValue || ruleTitle || t('lessons.untitled')}
      state={state}
      isLive={isLive}
      saveStatus={unsaved.status}
      savedAt={unsaved.savedAt}
      publishSlot={publishSlot}
      preview={
        <GrammarLessonPreview
          title={ruleTitleValue ?? ''}
          body={bodyValue ?? ''}
          examples={(examplesValue ?? []).map((e) => e.text)}
        />
      }
    >
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Field
            label={t('fields.title')}
            htmlFor="gr-rule-title"
            error={errors.ruleTitle?.message}
            required
          >
            <Input
              id="gr-rule-title"
              placeholder={t('grammar.ruleTitlePlaceholder')}
              hasError={!!errors.ruleTitle}
              disabled={isPending}
              {...register('ruleTitle', { onChange: () => unsaved.markDirty() })}
            />
          </Field>

          <Field
            label={t('grammar.topic')}
            htmlFor="gr-topic"
            hint={isSuggested ? t('grammar.topicHint') : undefined}
          >
            <Select
              value={topic}
              onValueChange={(value) => {
                setChosenTopic(value as GrammarRuleTopic);
                unsaved.markDirty();
              }}
              disabled={isPending || !rule}
            >
              <SelectTrigger id="gr-topic" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GRAMMAR_TOPICS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`grammar.topics.${value}` as 'grammar.topics.other')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t('grammar.explanationLang')}
              htmlFor="gr-lang"
              hint={explanationId ? t('grammar.langLocked') : undefined}
              error={errors.languageCode?.message}
              required
            >
              <Select
                value={languageValue}
                onValueChange={(value) => {
                  setValue('languageCode', value);
                  unsaved.markDirty();
                }}
                // A saved explanation keeps its language: the service has no way to change it.
                disabled={isPending || explanationId !== null}
              >
                <SelectTrigger id="gr-lang" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    ...languageOptions,
                    ...(languageOptions.some((o) => o.code === languageValue)
                      ? []
                      : [{ code: languageValue, name: languageValue }]),
                  ].map((option) => (
                    <SelectItem key={option.code} value={option.code}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t('grammar.explanationTitle')}
              htmlFor="gr-exp-title"
              error={errors.explanationTitle?.message}
              required
            >
              <Input
                id="gr-exp-title"
                placeholder={t('grammar.explanationTitlePlaceholder')}
                hasError={!!errors.explanationTitle}
                disabled={isPending}
                {...register('explanationTitle', { onChange: () => unsaved.markDirty() })}
              />
            </Field>
          </div>

          <EditorCard title={t('grammar.explanationSection')}>
            <Textarea
              rows={6}
              placeholder={t('grammar.bodyPlaceholder')}
              disabled={isPending}
              {...register('body', { onChange: () => unsaved.markDirty() })}
            />
          </EditorCard>

          <EditorCard
            title={t('grammar.examples')}
            right={
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => appendExample({ text: '' })}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                {t('grammar.addExample')}
              </Button>
            }
          >
            {exampleFields.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center text-sm">
                {t('grammar.examplesEmpty')}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {exampleFields.map((field, index) => (
                  <div
                    key={field.id}
                    className="flex items-center gap-2 rounded-[11px] border border-border bg-(--ssz-bg-base) p-2.5"
                  >
                    <div className="flex-1">
                      <Input
                        placeholder={t('grammar.examplePlaceholder')}
                        hasError={!!errors.examples?.[index]?.text}
                        disabled={isPending}
                        {...register(`examples.${index}.text`, {
                          onChange: () => unsaved.markDirty(),
                        })}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        removeExample(index);
                        unsaved.markDirty();
                      }}
                      aria-label={t('grammar.removeExample')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </EditorCard>

          <GrammarAtomsPanel
            ruleId={ruleId}
            otherRules={courseRules.filter((rule) => rule.id !== ruleId)}
            language={container.targetLanguage}
            level={container.difficultyLevel}
            atomExtra={(atom) =>
              counted ? (
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {countOf(atom.id) === 0
                    ? t('atoms.notExamined')
                    : t('atoms.examinedBy', { count: countOf(atom.id) })}
                  <NewExerciseButton
                    home={{
                      kind: 'rule',
                      id: ruleId,
                      title: `${ruleTitleValue} · ${atom.title}`,
                      atomId: atom.id,
                    }}
                    container={container}
                    label={t('atoms.newExercise')}
                    unsaved={unsaved.isDirty}
                    variant="ghost"
                  />
                </span>
              ) : null
            }
          />

          <RuleExercisesCard
            ruleId={ruleId}
            ruleTitle={ruleTitleValue}
            container={container}
            levelExercises={levelExercises}
            courseExercises={courseExercises}
            unsaved={unsaved.isDirty}
          />

          <Button
            type="button"
            onClick={() => {
              startTransition(async () => {
                const result = await saveAll(getValues());
                if (!result.ok) {
                  toast.error(tErrors(result.error));
                  return;
                }
                unsaved.markSaved();
                toast.success(t('grammar.saveSuccess'), { description: saveScope });
              });
            }}
            loading={isPending}
          >
            {t('form.save')}
          </Button>
        </div>
      )}
    </LessonEditorShell>
  );
}
