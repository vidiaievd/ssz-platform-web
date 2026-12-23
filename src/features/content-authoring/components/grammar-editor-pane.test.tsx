import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import type { Container } from '@/features/content/types';

// Creating an exercise is the picker's own business, and it reaches server actions.
vi.mock('./new-exercise-button', () => ({ NewExerciseButton: () => null }));
vi.mock('../actions/grammar', () => ({
  updateGrammarRuleAction: vi.fn(),
  saveGrammarExplanationAction: vi.fn(),
}));
vi.mock('../api/use-authoring-grammar', () => ({
  useAuthoringGrammarExplanations: vi.fn(),
  useAuthoringGrammarRule: () => ({ data: undefined }),
  // The pane reads the course's other rules to offer them as somewhere to move an atom.
  useAuthoringGrammarRules: () => ({ data: [] }),
}));
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const examination = vi.hoisted(() => ({ atoms: [] as { catalogAtomId: string }[] }));
vi.mock('../api/use-rule-examination', () => ({
  useRuleExamination: () => ({
    atoms: examination.atoms,
    countOf: () => 0,
    counted: false,
    pool: { data: [] },
    byExercise: new Map(),
  }),
}));
vi.mock('../api/use-grammar-catalog', () => ({
  useGrammarCatalog: () => ({
    data: { topics: [{ category: 'VERBS', atoms: [{ atomId: 'nb:passive.s-form' }] }] },
  }),
}));
// The atoms have their own tests; here only the topic above them matters.
vi.mock('./grammar-atoms-panel', () => ({ GrammarAtomsPanel: () => null }));

const { GrammarEditorPane } = await import('./grammar-editor-pane');
const { updateGrammarRuleAction, saveGrammarExplanationAction } =
  await import('../actions/grammar');
const { useAuthoringGrammarExplanations } = await import('../api/use-authoring-grammar');

const CONTAINER: Container = {
  id: 'module-1',
  slug: 'module-1',
  title: 'Samfunn og kultur',
  containerType: 'module',
  targetLanguage: 'no',
  difficultyLevel: 'A2',
  visibility: 'public',
  accessTier: 'free_within_school',
  ownerUserId: 'user-1',
  createdAt: '',
  updatedAt: '',
};

function renderPane() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <GrammarEditorPane
          kind="grammar"
          ruleId="rule-1"
          ruleTitle="Present tense"
          state="draft"
          isLive={false}
          container={CONTAINER}
          publishSlot={null}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(updateGrammarRuleAction).mockReset();
  vi.mocked(updateGrammarRuleAction).mockResolvedValue({ ok: true, value: undefined } as never);
  vi.mocked(saveGrammarExplanationAction).mockReset();
  vi.mocked(saveGrammarExplanationAction).mockResolvedValue({
    ok: true,
    value: { explanationId: 'exp-1' },
  } as never);
  vi.mocked(useAuthoringGrammarExplanations).mockReturnValue({
    data: [
      {
        id: 'exp-1',
        languageCode: 'en',
        title: 'How to form the present tense',
        body: 'Add -er to the verb stem.',
        examples: ['Jeg spiser et eple.'],
      },
    ],
    isLoading: false,
  } as never);
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('GrammarEditorPane', () => {
  it('renders the loaded explanation and examples in both the editor and the live preview', () => {
    renderPane();
    expect(screen.getByDisplayValue('Add -er to the verb stem.')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Jeg spiser et eple.')).toBeInTheDocument();
    expect(screen.getByText('Jeg spiser et eple.')).toBeInTheDocument();
  });

  it('saves body edits when save is pressed', async () => {
    renderPane();

    fireEvent.change(screen.getByPlaceholderText('Write explanation in Markdown…'), {
      target: { value: 'New explanation text.' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });

    expect(saveGrammarExplanationAction).toHaveBeenCalledWith('rule-1', 'exp-1', 'module-1', 'A2', {
      languageCode: 'en',
      title: 'How to form the present tense',
      body: 'New explanation text.',
      examples: [{ text: 'Jeg spiser et eple.' }],
    });
    expect(updateGrammarRuleAction).toHaveBeenCalledWith('rule-1', 'module-1', {
      title: 'Present tense',
    });
  });

  it('says the topic is suggested only when a catalogue atom suggested it', () => {
    const hint = enMessages.Authoring.grammar.topicHint;
    renderPane();
    expect(screen.queryByText(hint)).not.toBeInTheDocument();

    cleanup();
    examination.atoms = [{ catalogAtomId: 'nb:passive.s-form' }];
    renderPane();
    expect(screen.getByText(hint)).toBeInTheDocument();
    examination.atoms = [];
  });
});

