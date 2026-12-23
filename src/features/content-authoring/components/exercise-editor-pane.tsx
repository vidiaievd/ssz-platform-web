'use client';

import { useEffect, useState, useTransition, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Link } from '@/lib/i18n/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import type { Container, ExerciseInstruction, ExerciseWithAnswers } from '@/features/content/types';
import {
  fromPersisted,
  TEMPLATE_CODE,
  toContent,
  toExpectedAnswers,
  type WordBankGapFill,
} from '@/lib/shared-kernel/wordbank-gapfill';
import {
  fromPersisted as errorCorrectionFromPersisted,
  TEMPLATE_CODE as ERROR_CORRECTION_TEMPLATE_CODE,
  toContent as errorCorrectionToContent,
  toExpectedAnswers as errorCorrectionToExpectedAnswers,
  type ErrorCorrection,
} from '@/lib/shared-kernel/error-correction';
import {
  fromPersisted as translateFromPersisted,
  isTranslateCode,
  toContent as translateToContent,
  toExpectedAnswers as translateToExpectedAnswers,
  type Translate,
  type TranslateType,
} from '@/lib/shared-kernel/translate';
import {
  fromPersisted as matchPairsFromPersisted,
  TEMPLATE_CODE as MATCH_PAIRS_TEMPLATE_CODE,
  toContent as matchPairsToContent,
  toExpectedAnswers as matchPairsToExpectedAnswers,
  type MatchPairs,
} from '@/lib/shared-kernel/match-pairs';
import {
  fromPersisted as writingTaskFromPersisted,
  TEMPLATE_CODE as WRITING_TASK_TEMPLATE_CODE,
  toContent as writingTaskToContent,
  toExpectedAnswers as writingTaskToExpectedAnswers,
  type WritingTask,
} from '@/lib/shared-kernel/writing-task';
import {
  fromPersisted as shortAnswerFromPersisted,
  isShortAnswerDocument,
  TEMPLATE_CODE as SHORT_ANSWER_TEMPLATE_CODE,
  toContent as shortAnswerToContent,
  toExpectedAnswers as shortAnswerToExpectedAnswers,
} from '@/lib/shared-kernel/short-answer';
import {
  fromPersisted as multipleChoiceFromPersisted,
  isMultipleChoiceDocument,
  TEMPLATE_CODE as MULTIPLE_CHOICE_TEMPLATE_CODE,
  toContent as multipleChoiceToContent,
  toExpectedAnswers as multipleChoiceToExpectedAnswers,
} from '@/lib/shared-kernel/multiple-choice';
import {
  fromPersisted as multipleChoiceGroupFromPersisted,
  isMultipleChoiceGroupDocument,
  TEMPLATE_CODE as MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE,
  toContent as multipleChoiceGroupToContent,
  toExpectedAnswers as multipleChoiceGroupToExpectedAnswers,
} from '@/lib/shared-kernel/multiple-choice-group';
import {
  fromPersisted as sentenceSchemaFromPersisted,
  TEMPLATE_CODE as SENTENCE_SCHEMA_TEMPLATE_CODE,
  toContent as sentenceSchemaToContent,
  toExpectedAnswers as sentenceSchemaToExpectedAnswers,
} from '@/lib/shared-kernel/sentence-schema';
import {
  fromPersisted as sortIntoBucketsFromPersisted,
  TEMPLATE_CODE as SORT_INTO_BUCKETS_TEMPLATE_CODE,
  toContent as sortIntoBucketsToContent,
  toExpectedAnswers as sortIntoBucketsToExpectedAnswers,
} from '@/lib/shared-kernel/sort-into-buckets';
import {
  fromPersisted as highlightInTextFromPersisted,
  TEMPLATE_CODE as HIGHLIGHT_IN_TEXT_TEMPLATE_CODE,
  toContent as highlightInTextToContent,
  toExpectedAnswers as highlightInTextToExpectedAnswers,
} from '@/lib/shared-kernel/highlight-in-text';
import {
  fromPersisted as dictationFromPersisted,
  TEMPLATE_CODE as DICTATION_TEMPLATE_CODE,
  toContent as dictationToContent,
  toExpectedAnswers as dictationToExpectedAnswers,
} from '@/lib/shared-kernel/dictation';
import {
  fromPersisted as inflectionTableFromPersisted,
  TEMPLATE_CODE as INFLECTION_TABLE_TEMPLATE_CODE,
  toContent as inflectionTableToContent,
  toExpectedAnswers as inflectionTableToExpectedAnswers,
} from '@/lib/shared-kernel/inflection-table';
import {
  fromPersisted as readAloudFromPersisted,
  TEMPLATE_CODE as READ_ALOUD_TEMPLATE_CODE,
  toContent as readAloudToContent,
  toExpectedAnswers as readAloudToExpectedAnswers,
} from '@/lib/shared-kernel/read-aloud';
import {
  fromPersisted as minimalPairsFromPersisted,
  TEMPLATE_CODE as MINIMAL_PAIRS_TEMPLATE_CODE,
  toContent as minimalPairsToContent,
  toExpectedAnswers as minimalPairsToExpectedAnswers,
} from '@/lib/shared-kernel/minimal-pairs';
import {
  fromPersisted as informationTransferFromPersisted,
  TEMPLATE_CODE as INFORMATION_TRANSFER_TEMPLATE_CODE,
  toContent as informationTransferToContent,
  toExpectedAnswers as informationTransferToExpectedAnswers,
} from '@/lib/shared-kernel/information-transfer';
import type { MaterialKind } from '@/lib/content/lesson-types';

import { exerciseFormSchema, type ExerciseFormValues } from '../schemas/exercise';
import { DEFAULT_EXERCISE_VALUES, parseExerciseToForm } from '../lib/exercise-content';
import { updateExerciseAction } from '../actions/exercise';
import { useAuthoringExercise } from '../api/use-authoring-exercises';
import { authoringKeys } from '../api/keys';
import { LessonEditorShell } from './lesson-editor-shell';
import { ExerciseFields } from './exercise-fields';
import { GapFillBuilder } from './wordbank-gapfill/builder';
import type { SavedDocument } from './wordbank-gapfill/use-gap-fill-autosave';
import { GapFillPreview } from './wordbank-gapfill/gap-fill-preview';
import { ErrorCorrectionBuilder } from './error-correction/builder';
import { ErrorCorrectionPreview } from './error-correction/error-correction-preview';
import { TranslateBuilder } from './translate/builder';
import { TranslatePreview } from './translate/translate-preview';
import { MatchPairsBuilder } from './match-pairs/builder';
import { MatchPairsPreview } from './match-pairs/match-pairs-preview';
import { hasExplicitVariant } from './match-pairs/edits';
import { ShortAnswerBuilder } from './short-answer/builder';
import { ShortAnswerPreview } from './short-answer/short-answer-preview';
import type { ShortAnswerDocument } from './short-answer/edits';
import type { SavedDocument as SavedShortAnswer } from './short-answer/use-short-answer-autosave';
import { MultipleChoiceBuilder } from './multiple-choice/builder';
import { MultipleChoicePreview } from './multiple-choice/multiple-choice-preview';
import {
  applyAudioDraft,
  itemsOf,
  readAudioDraft,
  type AudioDraft,
} from '@/lib/shared-kernel/audio';

import { AuthoringContainerProvider } from './authoring-container-context';

import type { MultipleChoiceDocument } from './multiple-choice/edits';
import type { SavedDocument as SavedMultipleChoice } from './multiple-choice/use-multiple-choice-autosave';
import { MultipleChoiceGroupBuilder } from './multiple-choice-group/builder';
import { MultipleChoiceGroupPreview } from './multiple-choice-group/multiple-choice-group-preview';
import type { MultipleChoiceGroupDocument } from './multiple-choice-group/edits';
import type { SavedDocument as SavedMultipleChoiceGroup } from './multiple-choice-group/use-multiple-choice-group-autosave';
import { SortIntoBucketsBuilder } from './sort-into-buckets/builder';
import { SortIntoBucketsPreview } from './sort-into-buckets/sort-into-buckets-preview';
import type { SortIntoBucketsDocument } from './sort-into-buckets/edits';
import type { SavedDocument as SavedSortIntoBuckets } from './sort-into-buckets/use-sort-into-buckets-autosave';
import { HighlightInTextBuilder } from './highlight-in-text/builder';
import { HighlightInTextPreview } from './highlight-in-text/highlight-in-text-preview';
import type { HighlightInTextDocument } from './highlight-in-text/edits';
import type { SavedDocument as SavedHighlightInText } from './highlight-in-text/use-highlight-in-text-autosave';
import { DictationBuilder } from './dictation/builder';
import { DictationPreview } from './dictation/dictation-preview';
import type { DictationDocument } from './dictation/edits';
import type { SavedDocument as SavedDictation } from './dictation/use-dictation-autosave';
import { InflectionTableBuilder } from './inflection-table/builder';
import type { InflectionTableDocument } from './inflection-table/edits';
import { InflectionTablePreview } from './inflection-table/inflection-table-preview';
import type { SavedDocument as SavedInflectionTable } from './inflection-table/use-inflection-table-autosave';
import { ReadAloudBuilder } from './read-aloud/builder';
import type { ReadAloudDocument } from './read-aloud/edits';
import { ReadAloudPreview } from './read-aloud/read-aloud-preview';
import type { SavedDocument as SavedReadAloud } from './read-aloud/use-read-aloud-autosave';
import { MinimalPairsBuilder } from './minimal-pairs/builder';
import type { MinimalPairsDocument } from './minimal-pairs/edits';
import { MinimalPairsPreview } from './minimal-pairs/minimal-pairs-preview';
import type { SavedDocument as SavedMinimalPairs } from './minimal-pairs/use-minimal-pairs-autosave';
import { InformationTransferBuilder } from './information-transfer/builder';
import type { InformationTransferDocument } from './information-transfer/edits';
import { InformationTransferPreview } from './information-transfer/information-transfer-preview';
import type { SavedDocument as SavedInformationTransfer } from './information-transfer/use-information-transfer-autosave';
import { SentenceSchemaBuilder } from './sentence-schema/builder';
import { SentenceSchemaPreview } from './sentence-schema/sentence-schema-preview';
import type { SentenceSchemaDocument } from './sentence-schema/edits';
import type { SavedDocument as SavedSentenceSchema } from './sentence-schema/use-sentence-schema-autosave';
import { WritingTaskBuilder } from './writing-task/builder';
import { WritingTaskPreview } from './writing-task/writing-task-preview';
import type { SavedDocument as SavedWritingTask } from './writing-task/use-writing-task-autosave';
import type { SavedDocument as SavedMatchPairs } from './match-pairs/use-match-pairs-autosave';
import { ExerciseLinksPanel } from './exercise-links-panel';
import { ExerciseTargetsPanel } from './exercise-targets-panel';
import { ExerciseCoverageCard } from './exercise-coverage-card';
import { ExerciseLessonPreview } from './exercise-lesson-preview';
import type { LevelGrammarRule, LevelText } from '../lib/level-grammar-rules';
import { useErrorMessage } from '@/lib/errors/use-error-message';

interface ExerciseEditorPaneProps {
  kind: MaterialKind;
  exerciseId: string;
  lessonTitle: string | null;
  state: 'draft' | 'published' | null;
  /** Whether students can open this material right now — see `SaveScopeContext`. */
  isLive: boolean | null;
  container: Container;
  /** The grammar rules of this Leksjon; only the translate builder uses them so far. */
  grammarRules?: LevelGrammarRule[];
  /** The texts of this Leksjon, which an exercise may be written to. */
  levelTexts?: LevelText[];
  /** Where this exercise's marking queue lives. Offered only where one can fill up. */
  reviewHref?: string;
  publishSlot: ReactNode;
}

export function ExerciseEditorPane({
  kind,
  exerciseId,
  lessonTitle,
  state,
  isLive,
  grammarRules,
  levelTexts = [],
  container,
  reviewHref,
  publishSlot,
}: ExerciseEditorPaneProps) {
  const t = useTranslations('Authoring');
  const queryClient = useQueryClient();
  const { data: exercise, isLoading } = useAuthoringExercise(exerciseId);
  const initialValues = exercise ? parseExerciseToForm(exercise) : DEFAULT_EXERCISE_VALUES;
  const [previewValues, setPreviewValues] = useState<ExerciseFormValues>(initialValues);
  /** The gap-fill document as the builder currently has it, for the preview column. */
  const [gapFill, setGapFill] = useState<{
    exercise: WordBankGapFill;
    instructions: string;
  } | null>(null);
  /** The error-correction document as its builder currently has it, for the preview column. */
  const [errorCorrection, setErrorCorrection] = useState<ErrorCorrection | null>(null);
  /** The translate document as its builder currently has it, for the preview column. */
  const [translate, setTranslate] = useState<Translate | null>(null);
  /** The match-pairs document as its builder currently has it, for the preview column. */
  const [matchPairs, setMatchPairs] = useState<{
    exercise: MatchPairs;
    instructions: string;
  } | null>(null);

  /** The writing-task document as its builder currently has it, for the preview column. */
  const [writingTask, setWritingTask] = useState<WritingTask | null>(null);

  /** The short-answer document as its builder currently has it, for the preview column. */
  const [shortAnswer, setShortAnswer] = useState<ShortAnswerDocument | null>(null);

  /** The sentence-schema document as its builder currently has it, for the preview column. */
  const [sentenceSchema, setSentenceSchema] = useState<SentenceSchemaDocument | null>(null);

  /** The multiple-choice document as its builder currently has it, for the preview column. */
  const [multipleChoice, setMultipleChoice] = useState<MultipleChoiceDocument | null>(null);

  /** The statement table as its builder currently has it, for the preview column. */
  const [multipleChoiceGroup, setMultipleChoiceGroup] =
    useState<MultipleChoiceGroupDocument | null>(null);

  /** The sorting board as its builder currently has it, for the preview column. */
  const [sortIntoBuckets, setSortIntoBuckets] = useState<SortIntoBucketsDocument | null>(null);

  /** The marking exercise as its builder currently has it, for the preview column. */
  const [highlightInText, setHighlightInText] = useState<HighlightInTextDocument | null>(null);

  /** The dictation as its builder currently has it, for the preview column. */
  const [dictation, setDictation] = useState<DictationDocument | null>(null);

  /** The inflection table as its builder currently has it, for the preview column. */
  const [inflectionTable, setInflectionTable] = useState<InflectionTableDocument | null>(null);

  /** The speaking exercise as its builder currently has it, for the preview column. */
  const [readAloud, setReadAloud] = useState<ReadAloudDocument | null>(null);

  /** The listening-discrimination set as its builder currently has it, for the preview column. */
  const [minimalPairs, setMinimalPairs] = useState<MinimalPairsDocument | null>(null);

  /** The information-transfer blank as its builder currently has it, for the preview column. */
  const [informationTransfer, setInformationTransfer] =
    useState<InformationTransferDocument | null>(null);

  /**
   * Whichever builder is open, as it stands this second.
   *
   * The nine documents above are kept for the preview column; the axes card reads the
   * same thing for the same reason — the flags that move the channel (the audio toggle,
   * the gap-fill input mode, the translation direction) live inside the document, and a
   * card reading the saved copy would be a day behind the screen it sits under.
   */
  const liveDocument: unknown =
    gapFill?.exercise ??
    errorCorrection ??
    translate ??
    matchPairs?.exercise ??
    writingTask ??
    shortAnswer ??
    sentenceSchema ??
    multipleChoice ??
    multipleChoiceGroup ??
    sortIntoBuckets ??
    highlightInText ??
    dictation ??
    // The persisted shape, audio block included: the axes read `audio.enabled` and
    // `input.mode` off the document, and the builder's draft holds the former one level deeper.
    (inflectionTable !== null
      ? applyAudioDraft(
          { ...inflectionTableToContent(inflectionTable) } as unknown as Record<string, unknown>,
          inflectionTable.audio,
          INFLECTION_TABLE_TEMPLATE_CODE,
        )
      : null) ??
    (readAloud !== null
      ? applyAudioDraft(
          { ...readAloudToContent(readAloud) } as unknown as Record<string, unknown>,
          readAloud.audio,
          READ_ALOUD_TEMPLATE_CODE,
        )
      : null) ??
    // No audio block: the type carries its clips in the document (plan 72 §3.13).
    (minimalPairs !== null ? { ...minimalPairsToContent(minimalPairs) } : null) ??
    // The audio block is inline and `toContent` writes `enabled` from the source switch, so the
    // persisted shape already says which way `input` points (plan 73 §3.1).
    (informationTransfer !== null
      ? { ...informationTransferToContent(informationTransfer) }
      : null) ??
    null;

  const isGapFill = exercise?.templateCode === TEMPLATE_CODE;
  const isErrorCorrection = exercise?.templateCode === ERROR_CORRECTION_TEMPLATE_CODE;
  const isTranslate = isTranslateCode(exercise?.templateCode);
  const isMatchPairs = exercise?.templateCode === MATCH_PAIRS_TEMPLATE_CODE;
  const isWritingTask = exercise?.templateCode === WRITING_TASK_TEMPLATE_CODE;
  /*
    By the shape of the document as well as the template code — plan 51 §8 Q1. The 144
    exercises written in the old single-question form keep opening in the generic form,
    which is still the only thing that can edit them; everything created since phase 2 is
    of the new form and belongs to the builder. A dispatch on `templateCode` alone would
    send both to the same place and one of them would be wrong.

    The code half was not here until plan 53. `isShortAnswerDocument` asks whether
    `questions` is an array and nothing else, which was an unambiguous question for as long
    as this was the only template with a set in its content column — and `multiple_choice`
    is now the second. Without the code, a multiple-choice set opens in the short-answer
    builder, which reads it as five questions with no model answer.
  */
  const isShortAnswer =
    exercise?.templateCode === SHORT_ANSWER_TEMPLATE_CODE &&
    isShortAnswerDocument(exercise.content);
  /*
    By the template code, unlike `short_answer` — plan 52 §8 Q7. The old form of this type
    was removed from the catalogue rather than kept alive beside the new one, so there is
    no second shape to dispatch on: every `sentence_schema` exercise belongs to the
    builder, and a document that is not of the new form is refused by the runner and the
    server alike rather than opened in a form that could not edit it anyway.
  */
  const isSentenceSchema = exercise?.templateCode === SENTENCE_SCHEMA_TEMPLATE_CODE;
  /*
    By the shape of the document as well as the template code — plan 53 §3.9. This type has
    the largest tail of any: 121 of its 131 seeded exercises are still written in the old
    single-question form, and those keep opening in the generic form, which is the only
    thing that can edit them. Everything created since phase 5 is a set and belongs to the
    builder. The code alone would send both to the same place and one of them would be
    wrong; the shape alone would claim every set-shaped document for this builder.
  */
  const isMultipleChoice =
    exercise?.templateCode === MULTIPLE_CHOICE_TEMPLATE_CODE &&
    isMultipleChoiceDocument(exercise.content);
  /*
    By the shape of the document as well as the template code — plan 54 §1.2. Two seeded
    exercises were written in the old `items[]` form, where a question could carry its own
    options; the handoff's model has only columns shared by every row, so there is no
    migration and those two keep opening in the generic form until phase 7 retires it.
    Everything created since this phase is a table of `rows` and belongs to the builder.
  */
  const isMultipleChoiceGroup =
    exercise?.templateCode === MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE &&
    isMultipleChoiceGroupDocument(exercise.content);
  /*
    By the template code alone, like `sentence_schema` and unlike the types with an old
    form: the template is new, so there is no second shape to dispatch on, and the shape
    of a half-written board (no items at all) must never send it to the generic form
    (plan 53's lesson).
  */
  const isSortIntoBuckets = exercise?.templateCode === SORT_INTO_BUCKETS_TEMPLATE_CODE;
  /* By the template code alone, like `sort_into_buckets`: a new template with one shape. */
  const isHighlightInText = exercise?.templateCode === HIGHLIGHT_IN_TEXT_TEMPLATE_CODE;
  /* By the template code alone: a new template with one shape, and a half-written one (one
     empty sentence) must never fall through to the generic form (plan 53's lesson). */
  const isDictation = exercise?.templateCode === DICTATION_TEMPLATE_CODE;
  /* By the template code alone: a new template with one shape (plan 53's lesson). */
  const isInflectionTable = exercise?.templateCode === INFLECTION_TABLE_TEMPLATE_CODE;
  /* By the template code alone: a new template with one shape (plan 53's lesson). */
  const isReadAloud = exercise?.templateCode === READ_ALOUD_TEMPLATE_CODE;
  /* By the template code alone: a new template with one shape (plan 53's lesson). */
  const isMinimalPairs = exercise?.templateCode === MINIMAL_PAIRS_TEMPLATE_CODE;
  /* By the template code alone: a new template with one shape (plan 53's lesson). */
  const isInformationTransfer = exercise?.templateCode === INFORMATION_TRANSFER_TEMPLATE_CODE;

  return (
    /*
      Which course this builder is editing in, said once for every builder under it. The
      audio layer's `lesson` source reads it to offer the lessons of this course
      (plan 56 §3.8); nothing else needs it yet, and nothing had to be threaded for it.
    */
    <AuthoringContainerProvider containerId={container.id}>
      <LessonEditorShell
        kind={kind}
        title={lessonTitle || t('lessons.untitled')}
        state={state}
        isLive={isLive}
        // An exercise document waits in its draft whatever its placement says.
        savesHeldForPublish
        saveStatus="idle"
        savedAt={null}
        publishSlot={
          <>
            {/*
            Only for the templates whose attempts can reach a queue. Closed-form exercises
            are scored the moment they are handed in, so a link to their marking queue
            would lead to a page that is empty by construction.
          */}
            {reviewHref !== undefined &&
              (isTranslate || isErrorCorrection || isWritingTask || isShortAnswer) && (
                <Button asChild variant="outline" size="sm">
                  <Link href={reviewHref}>{t('review.openQueue')}</Link>
                </Button>
              )}
            {publishSlot}
          </>
        }
        preview={
          isGapFill && gapFill !== null ? (
            <GapFillPreview exercise={gapFill.exercise} instructions={gapFill.instructions} />
          ) : isErrorCorrection && errorCorrection !== null ? (
            <ErrorCorrectionPreview exercise={errorCorrection} />
          ) : isTranslate && translate !== null ? (
            <TranslatePreview exercise={translate} />
          ) : isMatchPairs && matchPairs !== null ? (
            <MatchPairsPreview
              exercise={matchPairs.exercise}
              instructions={matchPairs.instructions}
            />
          ) : isWritingTask && writingTask !== null ? (
            <WritingTaskPreview exercise={writingTask} />
          ) : isShortAnswer && shortAnswer !== null ? (
            <ShortAnswerPreview exercise={shortAnswer} />
          ) : isSentenceSchema && sentenceSchema !== null ? (
            <SentenceSchemaPreview exercise={sentenceSchema} />
          ) : isMultipleChoice && multipleChoice !== null ? (
            <MultipleChoicePreview exercise={multipleChoice} />
          ) : isMultipleChoiceGroup && multipleChoiceGroup !== null ? (
            <MultipleChoiceGroupPreview exercise={multipleChoiceGroup} />
          ) : isSortIntoBuckets && sortIntoBuckets !== null ? (
            <SortIntoBucketsPreview exercise={sortIntoBuckets} />
          ) : isHighlightInText && highlightInText !== null ? (
            <HighlightInTextPreview exercise={highlightInText} />
          ) : isDictation && dictation !== null ? (
            <DictationPreview exercise={dictation} />
          ) : isInflectionTable && inflectionTable !== null ? (
            <InflectionTablePreview exercise={inflectionTable} />
          ) : isReadAloud && readAloud !== null ? (
            <ReadAloudPreview exercise={readAloud} />
          ) : isMinimalPairs && minimalPairs !== null ? (
            <MinimalPairsPreview exercise={minimalPairs} />
          ) : isInformationTransfer && informationTransfer !== null ? (
            <InformationTransferPreview exercise={informationTransfer} />
          ) : (
            <ExerciseLessonPreview title={lessonTitle ?? ''} values={previewValues} />
          )
        }
      >
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        ) : isGapFill ? (
          // Gap-fill has its own three-step builder rather than a slice of the generic
          // exercise form: its answers live inside the sentences, so authoring them means
          // editing the document the kernel defines, not a set of fields.
          <GapFillBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={gapFillDocumentFrom(exercise, container.id)}
            initialInstructions={firstInstruction(exercise)?.instructionText ?? ''}
            initialHint={firstInstruction(exercise)?.hintText ?? ''}
            // Read off the raw column: the audio block belongs to no template, so
            // `fromPersisted` neither knows nor carries it (plan 56 phase 5).
            initialAudio={readAudioDraft(exercise.content, TEMPLATE_CODE)}
            onDocumentChange={(document, instructions) =>
              setGapFill({ exercise: document, instructions })
            }
            onSavedRemote={(updatedAt, saved) =>
              // The cached exercise is what the builder mounts from next time. Left as it
              // was fetched, that mount opens on a superseded version, and its first save
              // is refused as somebody else's edit — with no one else in the building.
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedGapFill(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isTranslate && exercise !== undefined ? (
          // Translate owns a document for the plainest reason of the three: the accepted
          // translations *are* the answer, and authoring them is writing a set of sentences
          // with a key each, not filling in a form field.
          <TranslateBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={translateDocumentFrom(exercise, container.id)}
            initialAudio={translateAudioFrom(exercise)}
            onDocumentChange={setTranslate}
            onSavedRemote={(updatedAt, saved, audio) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) =>
                  cached ? applySavedTranslate(cached, updatedAt, saved, audio) : cached,
              )
            }
          />
        ) : isErrorCorrection ? (
          // Error correction owns a document too, and for a sharper reason than gap-fill:
          // the mistakes are never written down, they are the difference between the two
          // sentences the author types. There is no set of form fields that could hold that.
          <ErrorCorrectionBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={errorCorrectionDocumentFrom(exercise, container.id)}
            initialAudio={readAudioDraft(exercise.content, exercise.templateCode)}
            onDocumentChange={setErrorCorrection}
            onSavedRemote={(updatedAt, saved, audio) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) =>
                  cached ? applySavedErrorCorrection(cached, updatedAt, saved, audio) : cached,
              )
            }
          />
        ) : isMatchPairs && exercise !== undefined ? (
          // Match pairs owns a document for the sharpest reason of the four: the pairing
          // *is* the content — a pair's right half is the answer to its left — so there is
          // no set of form fields that could hold it without writing the answer twice.
          <MatchPairsBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={matchPairsDocumentFrom(exercise, container.id)}
            initialAudio={readAudioDraft(exercise.content, MATCH_PAIRS_TEMPLATE_CODE)}
            initialInstructions={firstInstruction(exercise)?.instructionText ?? ''}
            // An absent `variant` parses as `pairs`, which carries the weaker publication
            // rule. Only the raw column can still say whether anyone chose it.
            initialVariantChosen={hasExplicitVariant(exercise.content)}
            onDocumentChange={(document, instructions) =>
              setMatchPairs({ exercise: document, instructions })
            }
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedMatchPairs(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isWritingTask && exercise !== undefined ? (
          // A writing task owns a document because there is no answer to hold: the exercise
          // *is* the task, the rubric a person marks against, and the settings that decide
          // what the student may see while writing. The generic form has a prompt field and
          // a word count, which is the shape this template left behind in plan 50.
          <WritingTaskBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={writingTaskDocumentFrom(exercise, container.id)}
            initialAudio={readAudioDraft(exercise.content, WRITING_TASK_TEMPLATE_CODE)}
            onDocumentChange={setWritingTask}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedWritingTask(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isShortAnswer && exercise != null ? (
          // Short answer owns a document because its key is not a list of accepted strings
          // but a set of semantic elements, each carrying the phrasings a student might use
          // — and those phrasings are the answer, written in the words the student is being
          // asked to find. The generic form has one question field and a comma-separated
          // list of accepted answers, which is the shape this template left behind in the
          // plan; documents still in that shape never reach here.
          <ShortAnswerBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={shortAnswerDocumentFrom(exercise)}
            onDocumentChange={setShortAnswer}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedShortAnswer(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isSentenceSchema && exercise != null ? (
          // Sentence schema owns a document because the answer is not written anywhere: it
          // *is* where each chunk sits on the board, and that same placement is the word
          // bank the student is handed. The generic form had a list of fields and a list of
          // tokens, which is the shape this template left behind in plan 52.
          <SentenceSchemaBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            targetLanguage={container.targetLanguage}
            initialExercise={sentenceSchemaDocumentFrom(exercise)}
            onDocumentChange={setSentenceSchema}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedSentenceSchema(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isMultipleChoice && exercise != null ? (
          // Multiple choice owns a document because the answer is not a field of it: which
          // option is right lives only in the key column, and every wrong option carries its
          // own rebuttal beside the rule behind the right one. The generic form had a
          // question, a flat option list and a single explanation — the shape this template
          // left behind in plan 53, and the shape the other 121 documents are still in.
          <MultipleChoiceBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            targetLanguage={container.targetLanguage}
            initialExercise={multipleChoiceDocumentFrom(exercise)}
            onDocumentChange={setMultipleChoice}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedMultipleChoice(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isMultipleChoiceGroup && exercise != null ? (
          // A statement table owns a document because its key is not a field of any row:
          // which column a statement belongs in is one id in the key column, shared with
          // nine other statements over one set of columns, and the line that settles it is
          // a quote from the passage beside it. The generic form had a context, a flat
          // option list and a set of questions free to carry their own options — the shape
          // this template left behind in plan 54, and the shape two documents are still in.
          <MultipleChoiceGroupBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            targetLanguage={container.targetLanguage}
            initialExercise={multipleChoiceGroupDocumentFrom(exercise)}
            onDocumentChange={setMultipleChoiceGroup}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) =>
                  cached ? applySavedMultipleChoiceGroup(cached, updatedAt, saved) : cached,
              )
            }
          />
        ) : isSortIntoBuckets && exercise != null ? (
          // A sorting board owns a document because its key is not a field of any tile:
          // which bucket an item belongs in (and the others it also fits) is in the key
          // column, and every wrong bucket owes an explanation beside it. The generic
          // form has no field for any of that.
          <SortIntoBucketsBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            targetLanguage={container.targetLanguage}
            initialExercise={sortIntoBucketsDocumentFrom(exercise)}
            onDocumentChange={setSortIntoBuckets}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedSortIntoBuckets(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isHighlightInText && exercise != null ? (
          // A marking exercise owns a document because its key is a set of character ranges
          // in the passage, per question, with a reason each — nothing the generic form has
          // a field for.
          <HighlightInTextBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={highlightInTextDocumentFrom(exercise)}
            onDocumentChange={setHighlightInText}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedHighlightInText(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isDictation && exercise != null ? (
          // A dictation owns a document because its key is sentences with reasons and focus
          // words, split across both columns, with a recording behind them — nothing the
          // generic form has a field for.
          <DictationBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={dictationDocumentFrom(exercise)}
            onDocumentChange={setDictation}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedDictation(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isInflectionTable && exercise != null ? (
          // A table owns a document because its key is a form per cell with a reason and
          // variants, split across both columns, over a pack of columns the author cannot
          // edit — nothing the generic form has a field for.
          <InflectionTableBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={inflectionTableDocumentFrom(exercise)}
            onDocumentChange={setInflectionTable}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedInflectionTable(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isReadAloud && exercise != null ? (
          // Speech owns a document because its key is a note and focus words per prompt and
          // four level descriptors per criterion, split across both columns — nothing the
          // generic form has a field for.
          <ReadAloudBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={readAloudDocumentFrom(exercise)}
            onDocumentChange={setReadAloud}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedReadAloud(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isMinimalPairs && exercise != null ? (
          // A set owns a document because its key is which clip is which word, over a pack of
          // contrast families the author cannot edit, with the teacher's note per pair in the
          // other column — nothing the generic form has a field for.
          <MinimalPairsBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={minimalPairsDocumentFrom(exercise)}
            onDocumentChange={setMinimalPairs}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) => (cached ? applySavedMinimalPairs(cached, updatedAt, saved) : cached),
              )
            }
          />
        ) : isInformationTransfer && exercise != null ? (
          // A blank owns a document because its key is an expected answer and a reason per cell,
          // split across both columns and read through a format pack the author cannot edit —
          // nothing the generic form has a field for.
          <InformationTransferBuilder
            key={exerciseId}
            exerciseId={exerciseId}
            containerId={container.id}
            initialExercise={informationTransferDocumentFrom(exercise)}
            onDocumentChange={setInformationTransfer}
            onSavedRemote={(updatedAt, saved) =>
              queryClient.setQueryData<ExerciseWithAnswers | null>(
                authoringKeys.exercise(exerciseId),
                (cached) =>
                  cached ? applySavedInformationTransfer(cached, updatedAt, saved) : cached,
              )
            }
          />
        ) : (
          <ExerciseForm
            // Remounts with fresh `defaultValues` when the loaded exercise changes.
            key={exerciseId}
            exerciseId={exerciseId}
            initialValues={initialValues}
            container={container}
            onValuesChange={setPreviewValues}
          />
        )}

        {/* Below whichever builder this exercise uses, and outside its form: the axes are
          their own resource with their own routes (plan 55 §3.5), so they save on their
          own and no builder's "Done" is responsible for them.
          Read from the document the builder is holding rather than from the one last
          saved — nine builders can move the channel from inside (the audio toggle, the
          translation direction, the gap-fill input mode), and an author who has to save
          and reopen to see it learns to distrust the number (plan 64, phase 8). */}
        {!isLoading && exercise != null && (
          <ExerciseCoverageCard
            className="mt-6"
            exerciseId={exerciseId}
            containerId={container.id}
            templateCode={exercise.templateCode}
            document={liveDocument ?? exercise.content}
          />
        )}

        {/* Beside the axes, and for the same reason: the address of each item is a table of
          its own (plan 63 §2 D), which is what lets one control serve every template
          instead of thirteen builders each learning the shape of their own gaps. */}
        {!isLoading && exercise != null && (
          <div className="mt-6">
            <ExerciseLinksPanel
              exerciseId={exerciseId}
              rules={grammarRules ?? []}
              texts={levelTexts}
            />
          </div>
        )}

        {!isLoading && exercise != null && (
          <div className="mt-6">
            <ExerciseTargetsPanel
              exerciseId={exerciseId}
              language={container.targetLanguage}
              level={container.difficultyLevel}
            />
          </div>
        )}
      </LessonEditorShell>
    </AuthoringContainerProvider>
  );
}

/**
 * The instruction row the builder edits: the one in the language the exercise is written in
 * (plan 100). `[0]` is only the fallback for an older service that sends no `sourceLanguage`
 * — taking it blindly showed a `ru` row and saved the edit under another label (1.8-172).
 */
function firstInstruction(exercise: ExerciseWithAnswers): ExerciseInstruction | undefined {
  const rows = exercise.instructions ?? [];
  return rows.find((i) => i.instructionLanguage === exercise.sourceLanguage) ?? rows[0];
}

/**
 * The stored columns as the kernel's document. `updatedAt` doubles as the autosave
 * concurrency token, and an exercise served without one would make every save
 * unconditional — so its absence is an empty token, which the server refuses.
 */
function gapFillDocumentFrom(exercise: ExerciseWithAnswers, containerId: string) {
  return fromPersisted(
    {
      id: exercise.id,
      moduleId: containerId,
      // The platform has no title on an exercise; instructions carry that job.
      title: '',
      instructions: firstInstruction(exercise)?.instructionText ?? '',
      updatedAt: exercise.updatedAt ?? '',
    },
    exercise.content,
    exercise.expectedAnswers,
  );
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedGapFill(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedDocument,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence, then the
    // layer that belongs to none of them.
    content: applyAudioDraft(
      { ...toContent(saved.exercise) },
      saved.audio,
      TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...toExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        {
          ...instruction,
          instructionText: saved.instructions.trim(),
          hintText: saved.hint.trim() || instruction.hintText,
        },
        ...rest,
      ],
    }),
  };
}

/** The stored columns as the kernel's error-correction document. See above for the token. */
function errorCorrectionDocumentFrom(
  exercise: ExerciseWithAnswers,
  containerId: string,
): ErrorCorrection {
  return errorCorrectionFromPersisted(
    {
      id: exercise.id,
      moduleId: containerId,
      title: '',
      instructions: firstInstruction(exercise)?.instructionText ?? '',
      updatedAt: exercise.updatedAt ?? '',
    },
    exercise.content,
    exercise.expectedAnswers,
  );
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedErrorCorrection(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: ErrorCorrection,
  audio: AudioDraft,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence, then the
    // layer that belongs to none of them.
    content: applyAudioDraft(
      { ...errorCorrectionToContent(saved) },
      audio,
      ERROR_CORRECTION_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...errorCorrectionToExpectedAnswers(saved) },
    ...(instruction && {
      instructions: [{ ...instruction, instructionText: saved.instructions.trim() }, ...rest],
    }),
  };
}

/** The stored columns as the kernel's match-pairs document. See above for the token. */
function matchPairsDocumentFrom(exercise: ExerciseWithAnswers, containerId: string): MatchPairs {
  return matchPairsFromPersisted(
    {
      id: exercise.id,
      moduleId: containerId,
      title: '',
      instructions: firstInstruction(exercise)?.instructionText ?? '',
      updatedAt: exercise.updatedAt ?? '',
    },
    exercise.content,
    exercise.expectedAnswers,
  );
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedMatchPairs(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedMatchPairs,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence, then the
    // layer that belongs to none of them.
    content: applyAudioDraft(
      { ...matchPairsToContent(saved.exercise) },
      saved.audio,
      MATCH_PAIRS_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...matchPairsToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [{ ...instruction, instructionText: saved.instructions.trim() }, ...rest],
    }),
  };
}

/** The stored columns as the kernel's writing-task document. See above for the token. */
function writingTaskDocumentFrom(exercise: ExerciseWithAnswers, containerId: string): WritingTask {
  return writingTaskFromPersisted(
    {
      id: exercise.id,
      moduleId: containerId,
      title: '',
      updatedAt: exercise.updatedAt ?? '',
    },
    exercise.content,
    exercise.expectedAnswers,
  );
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 *
 * The instruction row follows the document's own `instruction` rather than a field of its
 * own — one line, written to both places (see `use-writing-task-autosave.ts`).
 */
function applySavedWritingTask(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedWritingTask,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence, then the
    // layer that belongs to none of them.
    content: applyAudioDraft(
      { ...writingTaskToContent(saved.exercise) },
      saved.audio,
      WRITING_TASK_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...writingTaskToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/**
 * The stored columns as the kernel's short-answer document, plus the row's token.
 *
 * No `id`/`moduleId`/`title` envelope here, unlike the five before it: this kernel's
 * document is the content and nothing else (plan 51 §4), and the builder's envelope adds
 * only what it actually uses — `updatedAt`, which is the autosave concurrency token. An
 * exercise served without one would make every save unconditional, so its absence is an
 * empty token, which the server refuses.
 */
function shortAnswerDocumentFrom(exercise: ExerciseWithAnswers): ShortAnswerDocument {
  return {
    ...shortAnswerFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    // Read off the raw column: the audio block belongs to no template, so
    // `fromPersisted` neither knows nor carries it (plan 56 phase 5).
    audio: readAudioDraft(exercise.content, SHORT_ANSWER_TEMPLATE_CODE),
  };
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 *
 * The instruction row follows the document's own `instruction` rather than a field of its
 * own — one line, written to both places (see `use-short-answer-autosave.ts`).
 */
function applySavedShortAnswer(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedShortAnswer,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence,
    // then the layer that belongs to none of them. A cached document written
    // without it would hand a remounted builder an exercise whose audio had
    // vanished — and the next autosave would write that loss to the server.
    content: applyAudioDraft(
      { ...shortAnswerToContent(saved.exercise) },
      saved.exercise.audio,
      SHORT_ANSWER_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...shortAnswerToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/**
 * The stored columns as the kernel's sentence-schema document, plus the row's token.
 *
 * No `id`/`moduleId`/`title` envelope, as with `short_answer`: this kernel's document is
 * the content and nothing else, and the builder's envelope adds only what it uses —
 * `updatedAt`, the autosave concurrency token. An exercise served without one would make
 * every save unconditional, so its absence is an empty token, which the server refuses.
 */
function sentenceSchemaDocumentFrom(exercise: ExerciseWithAnswers): SentenceSchemaDocument {
  return {
    ...sentenceSchemaFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    // Read off the raw column: the audio block belongs to no template, so
    // `fromPersisted` neither knows nor carries it (plan 56 phase 6).
    audio: readAudioDraft(exercise.content, SENTENCE_SCHEMA_TEMPLATE_CODE),
  };
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 *
 * The instruction row follows the document's own `instruction` rather than a field of its
 * own — one line, written to both places (see `use-sentence-schema-autosave.ts`).
 */
function applySavedSentenceSchema(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedSentenceSchema,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence, then the
    // layer that belongs to none of them.
    content: applyAudioDraft(
      { ...sentenceSchemaToContent(saved.exercise) },
      saved.exercise.audio,
      SENTENCE_SCHEMA_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...sentenceSchemaToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/**
 * The stored columns as the kernel's multiple-choice document, plus the row's token.
 *
 * The two columns are joined here and nowhere else: `content` holds the questions and the
 * options as text, `expectedAnswers` which option is right, the rule and every rebuttal.
 * `fromPersisted` is what puts them back together, and it is deliberately total — a
 * document written before a field existed comes back with that field empty rather than
 * throwing, and `issues` reports what is actually missing.
 */
function multipleChoiceDocumentFrom(exercise: ExerciseWithAnswers): MultipleChoiceDocument {
  return {
    ...multipleChoiceFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    // Read off the raw column: the audio block belongs to no template, so
    // `fromPersisted` neither knows nor carries it (plan 56 phase 4).
    audio: readAudioDraft(exercise.content, MULTIPLE_CHOICE_TEMPLATE_CODE),
  };
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedMultipleChoice(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedMultipleChoice,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence,
    // then the layer that belongs to none of them. A cached document written
    // without it would hand a remounted builder an exercise whose audio had
    // vanished — and the next autosave would write that loss to the server.
    content: applyAudioDraft(
      { ...multipleChoiceToContent(saved.exercise) },
      saved.exercise.audio,
      MULTIPLE_CHOICE_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...multipleChoiceToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/**
 * The stored columns as the kernel's statement table, plus the row's token.
 *
 * The two columns are joined here and nowhere else: `content` holds the statements as text
 * with the columns they are answered over, `expectedAnswers` which column each belongs in,
 * the author's line and the quote that proves it. `fromPersisted` is what puts them back
 * together, and it is deliberately total — a document written before a field existed comes
 * back with that field empty rather than throwing, and `issues` reports what is missing.
 */
function multipleChoiceGroupDocumentFrom(
  exercise: ExerciseWithAnswers,
): MultipleChoiceGroupDocument {
  return {
    ...multipleChoiceGroupFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    audio: readAudioDraft(exercise.content, MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE),
  };
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedMultipleChoiceGroup(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedMultipleChoiceGroup,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence,
    // then the layer that belongs to none of them. A cached document written
    // without it would hand a remounted builder an exercise whose audio had
    // vanished — and the next autosave would write that loss to the server.
    content: applyAudioDraft(
      { ...multipleChoiceGroupToContent(saved.exercise) },
      saved.exercise.audio,
      MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...multipleChoiceGroupToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/** The stored columns as the kernel's sorting board, plus the row's token. */
function sortIntoBucketsDocumentFrom(exercise: ExerciseWithAnswers): SortIntoBucketsDocument {
  return {
    ...sortIntoBucketsFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    audio: readAudioDraft(exercise.content, SORT_INTO_BUCKETS_TEMPLATE_CODE),
  };
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedSortIntoBuckets(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedSortIntoBuckets,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The template's own persistence, then the layer that belongs to none of them: a cache
    // written without it would hand a remounted builder an exercise whose audio had
    // vanished, and the next autosave would write that loss to the server.
    content: applyAudioDraft(
      { ...sortIntoBucketsToContent(saved.exercise) },
      saved.exercise.audio,
      SORT_INTO_BUCKETS_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...sortIntoBucketsToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/** The stored columns as the kernel's marking exercise, plus the row's token. */
function highlightInTextDocumentFrom(exercise: ExerciseWithAnswers): HighlightInTextDocument {
  return {
    ...highlightInTextFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    audio: readAudioDraft(exercise.content, HIGHLIGHT_IN_TEXT_TEMPLATE_CODE),
  };
}

/** The cached exercise as the save left it — both columns, the audio block and the token. */
function applySavedHighlightInText(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedHighlightInText,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    content: applyAudioDraft(
      { ...highlightInTextToContent(saved.exercise) },
      saved.exercise.audio,
      HIGHLIGHT_IN_TEXT_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...highlightInTextToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/**
 * The stored columns as the kernel's dictation, plus the row's token. The audio block is part
 * of the document (`toContent` writes it), so no layer recipe is read on top (plan 68 ph. 7).
 */
function dictationDocumentFrom(exercise: ExerciseWithAnswers): DictationDocument {
  return {
    ...dictationFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
  };
}

/** The cached exercise as the save left it — both columns and the token. */
function applySavedDictation(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedDictation,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    content: { ...dictationToContent(saved.exercise) } as unknown as ExerciseWithAnswers['content'],
    expectedAnswers: { ...dictationToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/** The stored columns as the kernel's inflection table, plus the row's token and the audio draft. */
function inflectionTableDocumentFrom(exercise: ExerciseWithAnswers): InflectionTableDocument {
  return {
    ...inflectionTableFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    audio: readAudioDraft(exercise.content, INFLECTION_TABLE_TEMPLATE_CODE),
  };
}

/** The cached exercise as the save left it — both columns, the audio block and the token. */
function applySavedInflectionTable(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedInflectionTable,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The template's own persistence, then the layer that belongs to none of them: a cache
    // written without it would hand a remounted builder an exercise whose audio had vanished.
    content: applyAudioDraft(
      { ...inflectionTableToContent(saved.exercise) },
      saved.exercise.audio,
      INFLECTION_TABLE_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...inflectionTableToExpectedAnswers(saved.exercise) },
    ...(instruction && {
      instructions: [
        { ...instruction, instructionText: saved.exercise.instruction.trim() },
        ...rest,
      ],
    }),
  };
}

/** The stored columns as the kernel's translate document. See above for the token. */
function translateDocumentFrom(exercise: ExerciseWithAnswers, containerId: string): Translate {
  return translateFromPersisted(
    {
      id: exercise.id,
      moduleId: containerId,
      title: '',
      instructions: firstInstruction(exercise)?.instructionText ?? '',
      updatedAt: exercise.updatedAt ?? '',
    },
    exercise.templateCode as TranslateType,
    exercise.content,
    exercise.expectedAnswers,
  );
}

/**
 * The listening layer as this exercise carries it — plan 56 phase 6.
 *
 * With one adaptation no other type needs: a set whose sentences already have recordings
 * (plan 42) but no audio block predates the merge, and it opens as what it is — listening
 * on, one recording per sentence. Otherwise the switch would read "off" over an exercise
 * that plainly plays audio, and the first save would write that lie down.
 */
function translateAudioFrom(exercise: ExerciseWithAnswers): AudioDraft {
  const draft = readAudioDraft(exercise.content, exercise.templateCode);
  if (draft.present) return draft;

  const items = itemsOf(exercise.templateCode, exercise.content);
  if (!items.some((item) => (item.clip ?? '') !== '')) return draft;

  return { ...draft, audio: { ...draft.audio, enabled: true, source: 'items' } };
}

/**
 * The cached exercise as the save just left it on the server: both columns and the token,
 * so a later mount reads its own work rather than the version it started from.
 */
function applySavedTranslate(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: Translate,
  audio: AudioDraft,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  return {
    ...cached,
    updatedAt,
    // The same two steps the save itself takes: the template's own persistence, then the
    // layer that belongs to none of them.
    content: applyAudioDraft(
      { ...translateToContent(saved) },
      audio,
      saved.type,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...translateToExpectedAnswers(saved) },
    ...(instruction && {
      instructions: [{ ...instruction, instructionText: saved.instructions.trim() }, ...rest],
    }),
  };
}

interface ExerciseFormProps {
  exerciseId: string;
  initialValues: ExerciseFormValues;
  container: Container;
  onValuesChange: (values: ExerciseFormValues) => void;
}

function ExerciseForm({ exerciseId, initialValues, container, onValuesChange }: ExerciseFormProps) {
  const t = useTranslations('Authoring');
  const tErrors = useErrorMessage();
  // Not `useSaveScopeDescription`: that answers the placement question, and an
  // exercise document is held for publish either way.
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ExerciseFormValues>({
    resolver: zodResolver(exerciseFormSchema),
    defaultValues: initialValues,
  });

  const watched = useWatch({ control });
  useEffect(() => {
    onValuesChange({ ...DEFAULT_EXERCISE_VALUES, ...watched } as ExerciseFormValues);
  }, [watched, onValuesChange]);

  function onSubmit(data: ExerciseFormValues) {
    startTransition(async () => {
      const result = await updateExerciseAction(exerciseId, container.id, data);
      if (!result.ok) {
        toast.error(tErrors(result.error));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: authoringKeys.exercise(exerciseId) });
      await queryClient.invalidateQueries({ queryKey: authoringKeys.exercises(container.id) });
      toast.success(t('exercises.saveSuccess'), {
        description: t('saveScope.exerciseDraftToast'),
      });
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <ExerciseFields control={control} register={register} errors={errors} isPending={isPending} />
      <Button type="submit" loading={isPending}>
        {t('form.save')}
      </Button>
    </form>
  );
}

/** The stored columns as the kernel's read-aloud document, plus the row's token and the audio draft. */
function readAloudDocumentFrom(exercise: ExerciseWithAnswers): ReadAloudDocument {
  return {
    ...readAloudFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
    audio: readAudioDraft(exercise.content, READ_ALOUD_TEMPLATE_CODE),
  };
}

/** The cached exercise as the save left it — both columns, the audio block and the token. */
function applySavedReadAloud(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedReadAloud,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  const line = saved.exercise.instruction.trim();
  return {
    ...cached,
    updatedAt,
    // The template's own persistence, then the layer that belongs to none of them: a cache
    // written without it would hand a remounted builder an exercise whose audio had vanished.
    content: applyAudioDraft(
      { ...readAloudToContent(saved.exercise) },
      saved.exercise.audio,
      READ_ALOUD_TEMPLATE_CODE,
    ) as ExerciseWithAnswers['content'],
    expectedAnswers: { ...readAloudToExpectedAnswers(saved.exercise) },
    ...(instruction &&
      line !== '' && {
        instructions: [{ ...instruction, instructionText: line }, ...rest],
      }),
  };
}

/** The stored columns as the kernel's minimal-pairs document, plus the row's token. */
function minimalPairsDocumentFrom(exercise: ExerciseWithAnswers): MinimalPairsDocument {
  return {
    ...minimalPairsFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
  };
}

/** The cached exercise as the save left it — both columns and the token. */
function applySavedMinimalPairs(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedMinimalPairs,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  const line = saved.exercise.instruction.trim();
  return {
    ...cached,
    updatedAt,
    content: { ...minimalPairsToContent(saved.exercise) } as ExerciseWithAnswers['content'],
    expectedAnswers: { ...minimalPairsToExpectedAnswers(saved.exercise) },
    ...(instruction &&
      line !== '' && {
        instructions: [{ ...instruction, instructionText: line }, ...rest],
      }),
  };
}

/** The stored columns as the kernel's information-transfer document, plus the row's token. */
function informationTransferDocumentFrom(
  exercise: ExerciseWithAnswers,
): InformationTransferDocument {
  return {
    ...informationTransferFromPersisted(exercise.content, exercise.expectedAnswers),
    updatedAt: exercise.updatedAt ?? '',
  };
}

/** The cached exercise as the save left it — both columns and the token. */
function applySavedInformationTransfer(
  cached: ExerciseWithAnswers,
  updatedAt: string,
  saved: SavedInformationTransfer,
): ExerciseWithAnswers {
  const [instruction, ...rest] = cached.instructions ?? [];
  const line = saved.exercise.instruction.trim();
  return {
    ...cached,
    updatedAt,
    content: { ...informationTransferToContent(saved.exercise) } as ExerciseWithAnswers['content'],
    expectedAnswers: { ...informationTransferToExpectedAnswers(saved.exercise) },
    ...(instruction &&
      line !== '' && {
        instructions: [{ ...instruction, instructionText: line }, ...rest],
      }),
  };
}
