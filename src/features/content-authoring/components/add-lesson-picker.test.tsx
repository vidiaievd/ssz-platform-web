import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

vi.mock('../actions/lesson', () => ({ createLessonAction: vi.fn() }));
vi.mock('../actions/vocabulary', () => ({ createVocabularyListAction: vi.fn() }));
vi.mock('../actions/grammar', () => ({ createGrammarRuleAction: vi.fn() }));
vi.mock('../actions/exercise', () => ({ createExerciseAction: vi.fn() }));
vi.mock('../actions/default-instruction', () => ({ defaultInstructionAction: vi.fn() }));
vi.mock('../actions/gap-fill', () => ({ createGapFillAction: vi.fn() }));
vi.mock('../actions/error-correction', () => ({ createErrorCorrectionAction: vi.fn() }));
vi.mock('../actions/match-pairs', () => ({ createMatchPairsAction: vi.fn() }));
vi.mock('../actions/writing-task', () => ({ createWritingTaskAction: vi.fn() }));
vi.mock('../actions/short-answer', () => ({ createShortAnswerAction: vi.fn() }));
vi.mock('../actions/sentence-schema', () => ({ createSentenceSchemaAction: vi.fn() }));
vi.mock('../actions/multiple-choice', () => ({ createMultipleChoiceAction: vi.fn() }));
vi.mock('../actions/multiple-choice-group', () => ({ createMultipleChoiceGroupAction: vi.fn() }));
vi.mock('../actions/sort-into-buckets', () => ({ createSortIntoBucketsAction: vi.fn() }));
vi.mock('../actions/highlight-in-text', () => ({ createHighlightInTextAction: vi.fn() }));
vi.mock('../actions/dictation', () => ({ createDictationAction: vi.fn() }));
vi.mock('../actions/inflection-table', () => ({ createInflectionTableAction: vi.fn() }));
vi.mock('../actions/read-aloud', () => ({ createReadAloudAction: vi.fn() }));
vi.mock('../actions/minimal-pairs', () => ({ createMinimalPairsAction: vi.fn() }));
vi.mock('../actions/information-transfer', () => ({ createInformationTransferAction: vi.fn() }));
vi.mock('../actions/translate', () => ({
  createTranslateToTargetAction: vi.fn(),
  createTranslateFromTargetAction: vi.fn(),
}));
vi.mock('../actions/exercise-home', () => ({ settleNewExerciseAction: vi.fn() }));
vi.mock('../actions/container-item', () => ({ assignItemSectionAction: vi.fn() }));

const { AddLessonPicker } = await import('./add-lesson-picker');
const { createLessonAction } = await import('../actions/lesson');
const { createVocabularyListAction } = await import('../actions/vocabulary');
const { createGrammarRuleAction } = await import('../actions/grammar');
const { createExerciseAction } = await import('../actions/exercise');
const { createGapFillAction } = await import('../actions/gap-fill');
const { createMultipleChoiceAction } = await import('../actions/multiple-choice');
const { createMultipleChoiceGroupAction } = await import('../actions/multiple-choice-group');
const { createSortIntoBucketsAction } = await import('../actions/sort-into-buckets');
const { createHighlightInTextAction } = await import('../actions/highlight-in-text');
const { createDictationAction } = await import('../actions/dictation');
const { createInflectionTableAction } = await import('../actions/inflection-table');
const { createReadAloudAction } = await import('../actions/read-aloud');
const { createMinimalPairsAction } = await import('../actions/minimal-pairs');
const { createInformationTransferAction } = await import('../actions/information-transfer');
const { assignItemSectionAction } = await import('../actions/container-item');
const { settleNewExerciseAction } = await import('../actions/exercise-home');
const { defaultInstructionAction } = await import('../actions/default-instruction');

const DEFAULT_PROPS = {
  open: true,
  onOpenChange: vi.fn(),
  moduleContainerId: 'module-1',
  targetLanguage: 'no',
  difficultyLevel: 'A2' as const,
  visibility: 'public' as const,
  ownerSchoolId: 'school-1',
};

function renderPicker(onCreated = vi.fn(), extraProps: { sectionId?: string | null } = {}) {
  render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <AddLessonPicker {...DEFAULT_PROPS} {...extraProps} onCreated={onCreated} />
    </NextIntlClientProvider>,
  );
  return { onCreated };
}

beforeEach(() => {
  vi.mocked(createLessonAction).mockReset();
  vi.mocked(createVocabularyListAction).mockReset();
  vi.mocked(createGrammarRuleAction).mockReset();
  vi.mocked(createExerciseAction).mockReset();
  vi.mocked(createGapFillAction).mockReset();
  vi.mocked(assignItemSectionAction).mockReset();
  vi.mocked(defaultInstructionAction).mockReset();
  vi.mocked(settleNewExerciseAction).mockReset();
  vi.mocked(settleNewExerciseAction).mockResolvedValue({ ok: true, value: undefined });
  // A course explained in Ukrainian under an English interface.
  vi.mocked(defaultInstructionAction).mockResolvedValue({
    ok: true,
    value: 'Виконайте вправу.',
  });
  vi.mocked(assignItemSectionAction).mockResolvedValue({ ok: true, value: undefined } as never);
});

describe('AddLessonPicker', () => {
  // "Practice" is gone from the material list on purpose: exercises are offered
  // by template in their own group, so picking "an exercise" and then its type
  // asked a question the author had already answered.
  it('groups reading material and exercise templates in one step', () => {
    renderPicker();

    expect(screen.getByText('Reading & vocabulary')).toBeInTheDocument();
    for (const label of ['Vocabulary', 'Reading', 'Video', 'Listening', 'Grammar', 'Live class']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText('Practice')).not.toBeInTheDocument();

    expect(screen.getByText('Exercises')).toBeInTheDocument();
    expect(screen.getByText('Multiple choice group')).toBeInTheDocument();
    expect(screen.getByText('Gap-fill')).toBeInTheDocument();
  });

  it('creates a text lesson and reports the new item id', async () => {
    vi.mocked(createLessonAction).mockResolvedValue({
      ok: true,
      value: { itemId: 'item-1' },
    } as never);
    const { onCreated } = renderPicker();

    fireEvent.click(screen.getByText('Reading'));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('item-1'));
    expect(createLessonAction).toHaveBeenCalledWith(
      'module-1',
      'no',
      'A2',
      'public',
      { title: 'New Reading' },
      'text',
      // The owning school travels with every created material — without it the
      // backend rejects anything `school_private`.
      'school-1',
    );
  });

  it('creates a video lesson with kind=video', async () => {
    vi.mocked(createLessonAction).mockResolvedValue({
      ok: true,
      value: { itemId: 'item-2' },
    } as never);
    renderPicker();

    fireEvent.click(screen.getByText('Video'));

    await waitFor(() => expect(createLessonAction).toHaveBeenCalled());
    expect(createLessonAction).toHaveBeenCalledWith(
      'module-1',
      'no',
      'A2',
      'public',
      { title: 'New Video' },
      'video',
      'school-1',
    );
  });

  it('creates a vocabulary list', async () => {
    vi.mocked(createVocabularyListAction).mockResolvedValue({
      ok: true,
      value: { listId: 'list-1', itemId: 'item-3' },
    } as never);
    const { onCreated } = renderPicker();

    fireEvent.click(screen.getByText('Vocabulary'));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('item-3'));
  });

  it('no longer offers the two templates gap-fill replaced', () => {
    renderPicker();

    // Retired from creation only. Both still open and play: ~135 exercises use them.
    expect(screen.queryByText('Word bank gap-fill')).not.toBeInTheDocument();
    expect(screen.queryByText('Fill in the blank')).not.toBeInTheDocument();
  });

  it('creates a gap-fill from its own scaffold, not from the generic form', async () => {
    vi.mocked(createGapFillAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-9', itemId: 'item-9' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Gap-fill'));

    await waitFor(() => expect(createGapFillAction).toHaveBeenCalled());
    expect(createExerciseAction).not.toHaveBeenCalled();
    // The line stored is the course's, not the interface's (plan 91, 1.8-182).
    expect(vi.mocked(createGapFillAction).mock.calls[0]![4]).toBe('Виконайте вправу.');
    expect(defaultInstructionAction).toHaveBeenCalledWith('module-1');
  });

  it('creates a multiple choice from its own scaffold, not from the generic form', async () => {
    // The last of the thirteen templates to stop being created generically (plan 53 §8
    // Q5). Without the scaffold, "Add exercise → Multiple choice" writes the old
    // single-question shape, and the builder — which needs a set — never opens for it.
    vi.mocked(createMultipleChoiceAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-13', itemId: 'item-13' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Multiple choice'));

    await waitFor(() => expect(createMultipleChoiceAction).toHaveBeenCalled());
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it('creates a statement table from its own scaffold, not from the generic form', async () => {
    // Plan 54 phase 5. The generic form still opens the two documents of the old
    // `items[]` form, but nothing new is written that way: without the scaffold the
    // builder would mount on a document with no `rows`, which the template's schema
    // refuses outright.
    vi.mocked(createMultipleChoiceGroupAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-14', itemId: 'item-14' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Multiple choice group'));

    await waitFor(() => expect(createMultipleChoiceGroupAction).toHaveBeenCalled());
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it('creates a sorting task from its own scaffold, not from the generic form', async () => {
    // Plan 66 phase 7: the type enters the add menu only with a scaffold. The generic form
    // has no field for the buckets or for which one an item belongs in.
    vi.mocked(createSortIntoBucketsAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-15', itemId: 'item-15' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Sort into groups'));

    await waitFor(() => expect(createSortIntoBucketsAction).toHaveBeenCalled());
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it("leaves the marking exercise's instruction empty so the course language's own line is used", async () => {
    // Plan 67 phase 9: the picker's interface-language placeholder used to beat the pack, so
    // a Norwegian course opened on «Complete the exercise.».
    vi.mocked(createHighlightInTextAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-16', itemId: 'item-16' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Highlight in the text'));

    await waitFor(() => expect(createHighlightInTextAction).toHaveBeenCalled());
    expect(vi.mocked(createHighlightInTextAction).mock.calls[0]![4]).toBe('');
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it("creates a dictation from its own scaffold, with the course language's own instruction", async () => {
    // Plan 68 phase 7: a dictation owns its document — the generic form cannot write a key —
    // and, like the marking builder, starts from the pack's line rather than the placeholder.
    vi.mocked(createDictationAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-17', itemId: 'item-17' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Dictation'));

    await waitFor(() => expect(createDictationAction).toHaveBeenCalled());
    expect(vi.mocked(createDictationAction).mock.calls[0]![1]).toBe('no');
    expect(vi.mocked(createDictationAction).mock.calls[0]![4]).toBe('');
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it("creates an inflection table from its own scaffold, with the pack's own instruction (IT-X4)", async () => {
    // Plan 69 phase 7: the columns are the pack's, so the generic form cannot make one.
    vi.mocked(createInflectionTableAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-18', itemId: 'item-18' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Inflection table'));

    await waitFor(() => expect(createInflectionTableAction).toHaveBeenCalled());
    expect(vi.mocked(createInflectionTableAction).mock.calls[0]![1]).toBe('no');
    expect(vi.mocked(createInflectionTableAction).mock.calls[0]![4]).toBe('');
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it('creates a read-aloud exercise from its own scaffold, with no instruction of the picker’s (RA-B19)', async () => {
    // Plan 70 phase 8: the note and the descriptors are the key column, so the generic form
    // cannot make one. The line is the author's, in the course language — none is invented.
    vi.mocked(createReadAloudAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-19', itemId: 'item-19' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Read aloud'));

    await waitFor(() => expect(createReadAloudAction).toHaveBeenCalled());
    expect(vi.mocked(createReadAloudAction).mock.calls[0]![1]).toBe('no');
    // The picker's generic placeholder would hide the type's own line and the reader card's.
    expect(vi.mocked(createReadAloudAction).mock.calls[0]![4]).toBe('');
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it('creates a minimal-pairs exercise from its own scaffold (MP-B29)', async () => {
    // Plan 72 phase 8: the clips, the note per pair and the dials are one document in two
    // columns, so the generic form cannot make one.
    vi.mocked(createMinimalPairsAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-20', itemId: 'item-20' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Listen and choose'));

    await waitFor(() => expect(createMinimalPairsAction).toHaveBeenCalled());
    expect(vi.mocked(createMinimalPairsAction).mock.calls[0]![1]).toBe('no');
    // The picker's generic placeholder would hide the type's own line and the reader card's.
    expect(vi.mocked(createMinimalPairsAction).mock.calls[0]![4]).toBe('');
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it('creates an information-transfer exercise from its own scaffold (INF-B29)', async () => {
    // Plan 73 phase 7: the expected answers and the reasons live in the key column, keyed by
    // field id, so the generic form cannot make one.
    vi.mocked(createInformationTransferAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-21', itemId: 'item-21' },
    });
    renderPicker();

    fireEvent.click(screen.getByText('Fill in a form'));

    await waitFor(() => expect(createInformationTransferAction).toHaveBeenCalled());
    expect(vi.mocked(createInformationTransferAction).mock.calls[0]![1]).toBe('no');
    // The picker's generic placeholder would hide the type's own line and the reader card's.
    expect(vi.mocked(createInformationTransferAction).mock.calls[0]![4]).toBe('');
    expect(createExerciseAction).not.toHaveBeenCalled();
  });

  it('scaffolds a placeholder exercise on a template that has no builder of its own', async () => {
    vi.mocked(createExerciseAction).mockResolvedValue({
      ok: true,
      value: { exerciseId: 'ex-1', itemId: 'item-4' },
    } as never);
    const { onCreated } = renderPicker();

    fireEvent.click(screen.getByText('Put in order'));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('item-4'));
    expect(createExerciseAction).toHaveBeenCalledWith(
      'module-1',
      'no',
      'A2',
      'public',
      expect.objectContaining({
        templateCode: 'text_order',
        instructions: 'Виконайте вправу.',
        toLines: [
          { text: 'First line', speaker: '' },
          { text: 'Second line', speaker: '' },
        ],
      }),
      'school-1',
    );
  });

  it('shows an error toast and does not close on failure', async () => {
    vi.mocked(createGrammarRuleAction).mockResolvedValue({
      ok: false,
      error: { code: 'validation' },
    } as never);
    const onOpenChange = vi.fn();
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <AddLessonPicker {...DEFAULT_PROPS} onOpenChange={onOpenChange} onCreated={vi.fn()} />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByText('Grammar'));

    await waitFor(() => expect(createGrammarRuleAction).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
  it('says which section the new material will land in', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <AddLessonPicker
          open
          onOpenChange={vi.fn()}
          moduleContainerId="module-1"
          sectionId="section-1"
          sectionTitle="Nye ord"
          targetLanguage="no"
          difficultyLevel="A2"
          visibility="public"
          ownerSchoolId="school-1"
          onCreated={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('The new material goes into “Nye ord”.')).toBeInTheDocument();
  });

  it('files the new item into the section it was opened from', async () => {
    // Creating an item never assigns a section, so without this the material
    // lands ungrouped even though the author added it inside "Nye ord".
    vi.mocked(createLessonAction).mockResolvedValue({
      ok: true,
      value: { lessonId: 'lesson-1', itemId: 'item-1' },
    } as never);
    const { onCreated } = renderPicker(vi.fn(), { sectionId: 'section-nye-ord' });

    fireEvent.click(screen.getByText('Reading'));

    await waitFor(() =>
      expect(assignItemSectionAction).toHaveBeenCalledWith('module-1', 'item-1', 'section-nye-ord'),
    );
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('item-1'));
  });

  it('leaves the item where it landed when no section was given', async () => {
    vi.mocked(createLessonAction).mockResolvedValue({
      ok: true,
      value: { lessonId: 'lesson-1', itemId: 'item-1' },
    } as never);
    renderPicker();

    fireEvent.click(screen.getByText('Reading'));

    await waitFor(() => expect(createLessonAction).toHaveBeenCalled());
    expect(assignItemSectionAction).not.toHaveBeenCalled();
  });

  describe('what the exercise is for (plan 101, step 39)', () => {
    const TEXT = { kind: 'text' as const, id: 'lesson-1', title: 'Butikken' };
    const RULE = { kind: 'rule' as const, id: 'rule-1', title: 'Passiv' };

    function renderWith(props: Partial<React.ComponentProps<typeof AddLessonPicker>>) {
      vi.mocked(createMultipleChoiceAction).mockResolvedValue({
        ok: true,
        value: { exerciseId: 'ex-1', itemId: 'item-1' },
      });
      render(
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <AddLessonPicker {...DEFAULT_PROPS} {...props} onCreated={vi.fn()} />
        </NextIntlClientProvider>,
      );
    }

    const settledWith = (home: object | null, keepPlace = false) =>
      waitFor(() =>
        expect(settleNewExerciseAction).toHaveBeenCalledWith(
          'module-1',
          { exerciseId: 'ex-1', itemId: 'item-1' },
          home,
          keepPlace,
        ),
      );

    it('asks nothing and offers only exercises when created from a rule', async () => {
      renderWith({ home: RULE });

      expect(screen.getByText('Exercise for this rule')).toBeInTheDocument();
      expect(screen.queryByText('Reading')).not.toBeInTheDocument();
      expect(screen.queryByText('What is the exercise for')).not.toBeInTheDocument();
      fireEvent.click(screen.getByText('Multiple choice'));

      await settledWith(RULE);
    });

    it('preselects the only text of the module', async () => {
      renderWith({ homeChoices: [TEXT] });

      expect(screen.getByRole('radio', { name: 'Text «Butikken»' })).toBeChecked();
      fireEvent.click(screen.getByText('Multiple choice'));

      await settledWith(TEXT);
    });

    it('guesses nothing between a text and a rule', async () => {
      renderWith({ homeChoices: [TEXT, RULE] });

      expect(screen.getByRole('radio', { name: 'Nothing' })).toBeChecked();
      fireEvent.click(screen.getByText('Multiple choice'));

      await waitFor(() => expect(createMultipleChoiceAction).toHaveBeenCalled());
      expect(settleNewExerciseAction).not.toHaveBeenCalled();
    });

    it('keeps the section the author opened the picker from', async () => {
      renderWith({ homeChoices: [TEXT], sectionId: 'section-1' });

      fireEvent.click(screen.getByText('Multiple choice'));

      await settledWith(TEXT, true);
    });
  });
});
