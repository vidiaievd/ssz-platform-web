'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  MATERIAL_KINDS,
  getLessonTypeDefinition,
  type MaterialKind,
} from '@/lib/content/lesson-types';
import type { Result } from '@/lib/result';
import type { DifficultyLevel, LessonKind, Visibility } from '@/features/content/types';
import { TEMPLATE_CODE } from '@/lib/shared-kernel/wordbank-gapfill';
import { TEMPLATE_CODE as ERROR_CORRECTION_TEMPLATE_CODE } from '@/lib/shared-kernel/error-correction';
import { TRANSLATE_TYPES } from '@/lib/shared-kernel/translate';
import { TEMPLATE_CODE as MATCH_PAIRS_TEMPLATE_CODE } from '@/lib/shared-kernel/match-pairs';
import { TEMPLATE_CODE as WRITING_TASK_TEMPLATE_CODE } from '@/lib/shared-kernel/writing-task';
import { TEMPLATE_CODE as SHORT_ANSWER_TEMPLATE_CODE } from '@/lib/shared-kernel/short-answer';
import { TEMPLATE_CODE as SENTENCE_SCHEMA_TEMPLATE_CODE } from '@/lib/shared-kernel/sentence-schema';
import { TEMPLATE_CODE as MULTIPLE_CHOICE_TEMPLATE_CODE } from '@/lib/shared-kernel/multiple-choice';
import { TEMPLATE_CODE as MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE } from '@/lib/shared-kernel/multiple-choice-group';
import { TEMPLATE_CODE as SORT_INTO_BUCKETS_TEMPLATE_CODE } from '@/lib/shared-kernel/sort-into-buckets';
import { TEMPLATE_CODE as HIGHLIGHT_IN_TEXT_TEMPLATE_CODE } from '@/lib/shared-kernel/highlight-in-text';
import { TEMPLATE_CODE as DICTATION_TEMPLATE_CODE } from '@/lib/shared-kernel/dictation';
import { TEMPLATE_CODE as INFLECTION_TABLE_TEMPLATE_CODE } from '@/lib/shared-kernel/inflection-table';
import { TEMPLATE_CODE as READ_ALOUD_TEMPLATE_CODE } from '@/lib/shared-kernel/read-aloud';
import { TEMPLATE_CODE as MINIMAL_PAIRS_TEMPLATE_CODE } from '@/lib/shared-kernel/minimal-pairs';
import { TEMPLATE_CODE as INFORMATION_TRANSFER_TEMPLATE_CODE } from '@/lib/shared-kernel/information-transfer';

import { createLessonAction } from '../actions/lesson';
import { createVocabularyListAction } from '../actions/vocabulary';
import { createGrammarRuleAction } from '../actions/grammar';
import { createExerciseAction } from '../actions/exercise';
import { defaultInstructionAction } from '../actions/default-instruction';
import { createGapFillAction } from '../actions/gap-fill';
import { createErrorCorrectionAction } from '../actions/error-correction';
import { createMatchPairsAction } from '../actions/match-pairs';
import { createWritingTaskAction } from '../actions/writing-task';
import { createShortAnswerAction } from '../actions/short-answer';
import { createSentenceSchemaAction } from '../actions/sentence-schema';
import { createMultipleChoiceAction } from '../actions/multiple-choice';
import { createMultipleChoiceGroupAction } from '../actions/multiple-choice-group';
import { createSortIntoBucketsAction } from '../actions/sort-into-buckets';
import { createDictationAction } from '../actions/dictation';
import { createInflectionTableAction } from '../actions/inflection-table';
import { createReadAloudAction } from '../actions/read-aloud';
import { createMinimalPairsAction } from '../actions/minimal-pairs';
import { createInformationTransferAction } from '../actions/information-transfer';
import { createHighlightInTextAction } from '../actions/highlight-in-text';
import {
  createTranslateFromTargetAction,
  createTranslateToTargetAction,
} from '../actions/translate';
import { assignItemSectionAction } from '../actions/container-item';
import { settleNewExerciseAction } from '../actions/exercise-home';
import { defaultHome, homeKey, type ExerciseHome } from '../lib/exercise-home';
import { minimalExerciseValues } from '../lib/exercise-content';
import { CREATABLE_EXERCISE_TYPES, type CreatableExerciseType } from '../schemas/exercise';
import { exerciseType } from '../lib/exercise-type-registry';
import { useErrorMessage } from '@/lib/errors/use-error-message';

interface AddLessonPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The target module's own container id — items attach to its draft version. */
  moduleContainerId: string;
  /**
   * Section to file the new item under. Creating an item never assigns one, so
   * without this everything lands ungrouped — fine when the picker is opened
   * from a module row, wrong when it is opened from inside a named section.
   */
  sectionId?: string | null;
  targetLanguage: string;
  difficultyLevel: DifficultyLevel;
  visibility: Visibility;
  /** Names the section in the dialog, so a section-scoped ＋ says where its material will land. */
  sectionTitle?: string | null;
  /** The course's owning school — required for `school_private` material. */
  ownerSchoolId?: string | null;
  /**
   * The text or rule the author is creating from: only exercises are offered and nothing is
   * asked — the link is already known.
   */
  home?: ExerciseHome;
  /** The texts and rules of this module, for the general button's «what is it for». */
  homeChoices?: ExerciseHome[];
  /** Called after the draft item is created, so the caller can refetch the tree and select it. */
  onCreated: (itemId: string) => void;
}

/**
 * Templates whose exercise is a document of their own rather than a filled-in generic
 * form. They share a creation signature because they need the same thing: a scaffold
 * their own builder can open, valid against the template's schema from the first save.
 */
type OwnBuilderTemplate =
  | typeof TEMPLATE_CODE
  | typeof ERROR_CORRECTION_TEMPLATE_CODE
  | typeof MATCH_PAIRS_TEMPLATE_CODE
  | typeof WRITING_TASK_TEMPLATE_CODE
  | typeof SHORT_ANSWER_TEMPLATE_CODE
  | typeof SENTENCE_SCHEMA_TEMPLATE_CODE
  | typeof MULTIPLE_CHOICE_TEMPLATE_CODE
  | typeof MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE
  | typeof SORT_INTO_BUCKETS_TEMPLATE_CODE
  | typeof HIGHLIGHT_IN_TEXT_TEMPLATE_CODE
  | typeof DICTATION_TEMPLATE_CODE
  | typeof INFLECTION_TABLE_TEMPLATE_CODE
  | typeof READ_ALOUD_TEMPLATE_CODE
  | typeof MINIMAL_PAIRS_TEMPLATE_CODE
  | typeof INFORMATION_TRANSFER_TEMPLATE_CODE
  | (typeof TRANSLATE_TYPES)[number];

const OWN_BUILDER_SCAFFOLDS: Record<OwnBuilderTemplate, typeof createGapFillAction> = {
  [TEMPLATE_CODE]: createGapFillAction,
  [ERROR_CORRECTION_TEMPLATE_CODE]: createErrorCorrectionAction,
  // Without a scaffold this template's content schema refuses the exercise outright:
  // it requires a pair, and the generic form has no way to write one.
  [MATCH_PAIRS_TEMPLATE_CODE]: createMatchPairsAction,
  // The generic form's writing_task fields describe the shape this template left behind
  // in plan 50. Without a scaffold a new exercise would be created in the old shape and
  // refused by the template's schema — and the builder would open on nothing.
  [WRITING_TASK_TEMPLATE_CODE]: createWritingTaskAction,
  // The generic form still edits the 144 `short_answer` documents of the old form, but
  // nothing new is written that way (plan 51 §8 Q1). Without a scaffold a new exercise
  // would be created single-question, and the builder — which dispatches on the shape of
  // the document — would never open for it.
  [SHORT_ANSWER_TEMPLATE_CODE]: createShortAnswerAction,
  // Unlike short answer, there is no old form left to create by accident: plan 52 §8 Q7
  // rewrote all seven documents of this type, so the scaffold is the only way in. Without
  // one the template's content schema refuses the exercise outright — it wants `rows`,
  // and the generic form has no way to write one.
  [SENTENCE_SCHEMA_TEMPLATE_CODE]: createSentenceSchemaAction,
  // The eighth entry and the last of the thirteen templates to get one. This type was the
  // platform's default — `DEFAULT_EXERCISE_VALUES.templateCode` — which is exactly why it
  // was still being created in the generic form long after every other type had its own
  // builder (plan 53 §8 Q5). Without a scaffold the builder opens on a document that has
  // no questions array at all, and the template's schema refuses it.
  [MULTIPLE_CHOICE_TEMPLATE_CODE]: createMultipleChoiceAction,
  // The ninth, and the first whose generic form is not left behind by a rewrite so much
  // as by a redesign: the old shape let every question carry its own options, which the
  // handoff's model has no room for at all (plan 54 §8 Q1). Two seeded documents are
  // still readable in the old form; nothing new is written that way, because without a
  // scaffold the builder would open on a document with no `rows` and the template's
  // schema would refuse it.
  [MULTIPLE_CHOICE_GROUP_TEMPLATE_CODE]: createMultipleChoiceGroupAction,
  // The tenth. The template's content schema has no `minItems`, so a document made by the
  // generic form would be accepted and open on nothing the builder can use; the scaffold
  // is two empty buckets and three empty items (plan 66 §4.1).
  [SORT_INTO_BUCKETS_TEMPLATE_CODE]: createSortIntoBucketsAction,
  // The eleventh. The passage, the questions and the key are one document split across both
  // columns; the scaffold is an empty passage and one empty question, with the course
  // language's instruction (plan 67 §3.7).
  [HIGHLIGHT_IN_TEXT_TEMPLATE_CODE]: createHighlightInTextAction,
  // The twelfth. One empty sentence, listening switched on with the defaults of DECISIONS §7,
  // and the course language stamped as the pack that classifies its errors (plan 68 Q2-A).
  [DICTATION_TEMPLATE_CODE]: createDictationAction,
  // The fourteenth. The course language's first paradigm with every slot in play and no rows;
  // the columns are the pack's, so a document made by the generic form would have none
  // (plan 69 §3.7).
  [INFLECTION_TABLE_TEMPLATE_CODE]: createInflectionTableAction,
  // The fifteenth. One empty `read` prompt, the course language's default rubric and the dials
  // of DECISIONS §7; the listening note and the descriptors live in the key column, so a
  // document made by the generic form would have no key at all (plan 70 §3.1).
  [READ_ALOUD_TEMPLATE_CODE]: createReadAloudAction,
  // The sixteenth. One empty pair in the course language and no family chosen; the clips, the
  // note per pair and the dials live in the document, so one made by the generic form would be
  // a shape the builder cannot open (plan 72 §3.1).
  [MINIMAL_PAIRS_TEMPLATE_CODE]: createMinimalPairsAction,
  // The seventeenth. A text source and one empty field in the course language; the expected
  // answers and the reasons live in the key column, keyed by field id, so a document made by the
  // generic form would have no key at all (plan 73 §3.1).
  [INFORMATION_TRANSFER_TEMPLATE_CODE]: createInformationTransferAction,
  // Two codes, two scaffolds: the worked pair a new exercise opens with has to read the
  // way its direction says (plan 42, decision 3).
  translate_to_target: createTranslateToTargetAction,
  translate_from_target: createTranslateFromTargetAction,
};

function hasOwnBuilder(code: CreatableExerciseType): code is OwnBuilderTemplate {
  return code in OWN_BUILDER_SCAFFOLDS;
}

/** Scaffolds that write their own instruction when the picker hands them an empty one. */
const WRITES_OWN_INSTRUCTION: ReadonlySet<string> = new Set([
  HIGHLIGHT_IN_TEXT_TEMPLATE_CODE,
  DICTATION_TEMPLATE_CODE,
  INFLECTION_TABLE_TEMPLATE_CODE,
  READ_ALOUD_TEMPLATE_CODE,
  MINIMAL_PAIRS_TEMPLATE_CODE,
  INFORMATION_TRANSFER_TEMPLATE_CODE,
]);

// An explanation page and a dialogue come from a course seed; the picker does not offer them yet.
type PickableLessonKind = Exclude<LessonKind, 'guide' | 'dialogue'>;
const LESSON_KINDS: readonly PickableLessonKind[] = ['text', 'video', 'audio', 'live'];

function isLessonKind(kind: MaterialKind): kind is PickableLessonKind {
  return (LESSON_KINDS as readonly MaterialKind[]).includes(kind);
}

/**
 * Reading material, in the order an author builds a sub-lesson: new words, then
 * the text and its recordings, then the grammar behind it. `exercise` is absent
 * because exercises are offered by template in their own group — picking
 * "exercise" and then a template was a step that asked a question the author
 * had already answered.
 */
const MATERIAL_GROUP: readonly MaterialKind[] = MATERIAL_KINDS.filter((k) => k !== 'exercise');

export function AddLessonPicker({
  open,
  onOpenChange,
  moduleContainerId,
  sectionId,
  sectionTitle,
  targetLanguage,
  difficultyLevel,
  visibility,
  ownerSchoolId,
  home,
  homeChoices = [],
  onCreated,
}: AddLessonPickerProps) {
  const t = useTranslations('Authoring');
  const tContent = useTranslations('Content');
  const tExercises = useTranslations('Authoring.exercises');
  const tErrors = useErrorMessage();
  const [isPending, startTransition] = useTransition();
  const [pendingKind, setPendingKind] = useState<MaterialKind | null>(null);
  /* An exercise can't be created from a title alone: its shape depends on the
     template, and the template is immutable once the backend has bound it. So
     picking "exercise" opens a second step rather than creating anything. */
  const [pendingTemplate, setPendingTemplate] = useState<CreatableExerciseType | null>(null);
  /** `undefined` until the author answers; the preselection then stands. */
  const [answered, setAnswered] = useState<ExerciseHome | null>();
  const chosenHome = home ?? (answered !== undefined ? answered : defaultHome(homeChoices));

  function reset() {
    setPendingKind(null);
    setPendingTemplate(null);
    setAnswered(undefined);
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  function handlePick(kind: MaterialKind) {
    if (isPending) return;
    setPendingKind(kind);
    const title = t('addLesson.defaultTitle', {
      type: tContent(`materialType.${kind}` as 'materialType.text'),
    });

    startTransition(async () => {
      const result = await (async () => {
        if (isLessonKind(kind)) {
          return createLessonAction(
            moduleContainerId,
            targetLanguage,
            difficultyLevel,
            visibility,
            { title },
            kind,
            ownerSchoolId,
          );
        }
        if (kind === 'vocab') {
          return createVocabularyListAction(
            moduleContainerId,
            targetLanguage,
            difficultyLevel,
            visibility,
            { title },
            ownerSchoolId,
          );
        }
        if (kind === 'grammar') {
          return createGrammarRuleAction(
            moduleContainerId,
            targetLanguage,
            difficultyLevel,
            visibility,
            { title },
            ownerSchoolId,
          );
        }
        throw new Error(`Unhandled material kind: ${kind}`);
      })();

      setPendingKind(null);
      await finish(result);
    });
  }

  /** Second step: create the exercise on the template the author picked. */
  function handlePickTemplate(templateCode: CreatableExerciseType) {
    if (isPending) return;
    setPendingTemplate(templateCode);
    const prompt = t('addLesson.defaultTitle', {
      type: tContent(`materialType.exercise` as 'materialType.text'),
    });
    startTransition(async () => {
      // Some scaffolds write a line of their own when handed none: the marking and dictation
      // builders their pack's (plan 67 §3.7), inflection table, read aloud, minimal pairs and
      // information transfer one that names the task. The picker has no field to type one in,
      // so a generic placeholder would beat that line every time — and, stored as the
      // instruction, it also hid the reader card's own. Empty means «use the type's line».
      // Everyone else gets the generic line in the language the course is explained in, which
      // only the server knows: it is stored labelled with that language (plan 91, 1.8-182).
      let instructions = '';
      if (!WRITES_OWN_INSTRUCTION.has(templateCode)) {
        const line = await defaultInstructionAction(moduleContainerId);
        if (!line.ok) {
          setPendingTemplate(null);
          toast.error(tErrors(line.error));
          return;
        }
        instructions = line.value;
      }

      // Templates with their own builder are not shapes of the generic exercise form —
      // they own a whole document — so they are created from their own scaffold.
      const result = hasOwnBuilder(templateCode)
        ? await OWN_BUILDER_SCAFFOLDS[templateCode](
            moduleContainerId,
            targetLanguage,
            difficultyLevel,
            visibility,
            instructions,
            ownerSchoolId,
          )
        : await createExerciseAction(
            moduleContainerId,
            targetLanguage,
            difficultyLevel,
            visibility,
            minimalExerciseValues(templateCode, prompt, instructions),
            ownerSchoolId,
          );

      setPendingTemplate(null);
      await finish(result, chosenHome);
    });
  }

  /** Shared tail of both steps: report, close, and hand the new item to the caller. */
  async function finish(
    result: Result<{ itemId?: string; exerciseId?: string }>,
    target?: ExerciseHome | null,
  ) {
    if (!result.ok) {
      toast.error(tErrors(result.error));
      return;
    }
    if (!result.value.itemId) {
      toast.error(tErrors('unknown'));
      return;
    }
    // The item exists either way; a failed filing is worth a toast, not a
    // rollback — the author can move it with the section select.
    if (sectionId) {
      const assigned = await assignItemSectionAction(
        moduleContainerId,
        result.value.itemId,
        sectionId,
      );
      if (!assigned.ok) toast.error(tErrors(assigned.error));
    }
    const { itemId, exerciseId } = result.value;
    // Same rule as the filing: the exercise exists, so a failed link is a toast.
    if (target && exerciseId) {
      const settled = await settleNewExerciseAction(
        moduleContainerId,
        { exerciseId, itemId },
        target,
        Boolean(sectionId),
      );
      if (!settled.ok) toast.error(tErrors(settled.error));
    }
    reset();
    onOpenChange(false);
    onCreated(itemId);
  }

  const exerciseDef = getLessonTypeDefinition('exercise');

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {home ? t(`addLesson.titleFor.${home.kind}`) : t('addLesson.title')}
          </DialogTitle>
          <DialogDescription>
            {home
              ? home.title
              : sectionTitle
                ? t('addLesson.intoSection', { section: sectionTitle })
                : t('addLesson.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto">
          {home ? null : (
            <section>
              <h3 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                {t('addLesson.groupMaterial')}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MATERIAL_GROUP.map((kind) => {
                  const def = getLessonTypeDefinition(kind);
                  const Icon = def.icon;
                  return (
                    <PickerCard
                      key={kind}
                      label={tContent(`materialType.${kind}` as 'materialType.text')}
                      hueVar={def.hueVar}
                      icon={<Icon size={16} style={{ color: `var(${def.hueVar})` }} />}
                      disabled={isPending}
                      busy={pendingKind === kind}
                      onClick={() => handlePick(kind)}
                    />
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              {t('addLesson.groupExercises')}
            </h3>
            {!home && homeChoices.length > 0 ? (
              <fieldset className="mb-3">
                <legend className="mb-1.5 text-xs text-muted-foreground">
                  {t('addLesson.homeQuestion')}
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {[...homeChoices, null].map((choice) => {
                    const key = choice ? homeKey(choice) : 'none';
                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-2 has-focus-visible:ring-ring"
                      >
                        <input
                          type="radio"
                          name="exercise-home"
                          className="sr-only"
                          checked={(chosenHome ? homeKey(chosenHome) : 'none') === key}
                          disabled={isPending}
                          onChange={() => setAnswered(choice)}
                        />
                        {choice
                          ? t(`addLesson.homeChoice.${choice.kind}`, { title: choice.title })
                          : t('addLesson.homeNone')}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CREATABLE_EXERCISE_TYPES.map((code) => {
                // One picture per type here too, and the same picture the tree
                // will draw once the block exists: the menu is where an author
                // first learns the pairing.
                const Icon = exerciseType(code)?.icon ?? exerciseDef.icon;
                return (
                  <PickerCard
                    key={code}
                    label={tExercises(`types.${code}`)}
                    hueVar={exerciseDef.hueVar}
                    icon={<Icon size={16} style={{ color: `var(${exerciseDef.hueVar})` }} />}
                    disabled={isPending}
                    busy={pendingTemplate === code}
                    onClick={() => handlePickTemplate(code)}
                  />
                );
              })}
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PickerCard({
  label,
  hueVar,
  icon,
  disabled,
  busy,
  onClick,
}: {
  label: string;
  hueVar: string;
  icon: React.ReactNode;
  disabled: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md"
        style={{ background: `color-mix(in oklch, var(${hueVar}) 16%, transparent)` }}
      >
        {icon}
      </span>
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {busy && <span className="ml-auto text-xs text-muted-foreground">…</span>}
    </button>
  );
}
