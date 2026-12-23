import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GrammarCatalog } from '@/features/content/types';
import { enMessages } from '@/lib/i18n/messages';

import type { ExerciseTargets, TargetSuggestions } from '../types';

const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: (...args: unknown[]) => toastError(...args) },
}));

const { ExerciseTargetsPanel } = await import('./exercise-targets-panel');

/** What the exercise is linked to; empty unless a test says otherwise. */
let textLinks: { lessonId: string; title: string; kind: string }[] = [];
let ruleLinks: { ruleId: string; title: string }[] = [];

const TARGETS: ExerciseTargets = {
  exerciseId: 'ex-1',
  templateCode: 'word_bank_gap_fill',
  addressable: true,
  items: [
    {
      itemKey: 's1#5',
      label: 'G1 — huset',
      targets: [
        {
          atomType: 'grammar_rule_atom',
          atomId: 'atom-1',
          role: 'focus',
          atomTitle: 'Definite singular',
          track: 'grammar',
          broken: null,
        },
      ],
    },
    { itemKey: 's1#9', label: 'G2 — bøkene', targets: [] },
    {
      itemKey: 's2#3',
      label: 'G3 — bilen',
      targets: [
        {
          atomType: 'vocabulary_item',
          atomId: 'word-9',
          role: 'context',
          atomTitle: 'bil',
          track: 'lexis',
          broken: 'item_missing',
        },
      ],
    },
  ],
};

const SUGGESTIONS: TargetSuggestions = {
  exerciseId: 'ex-1',
  templateCode: 'word_bank_gap_fill',
  items: [
    {
      itemKey: 's1#9',
      label: 'G2 — bøkene',
      alreadyAddressed: false,
      suggestions: [
        {
          atomType: 'vocabulary_item',
          atomId: 'word-2',
          title: 'bok',
          track: 'lexis',
          role: 'context',
          reason: 'word_inflected',
          confident: true,
        },
      ],
    },
  ],
  rulesWithoutAtoms: [{ ruleId: 'rule-9', title: 'Passiv' }],
};

const CATALOG: GrammarCatalog = {
  language: 'nb',
  locale: 'en',
  topics: [
    {
      topicId: 'nb:passive',
      category: 'VOICE',
      title: 'Passive',
      atoms: [
        { atomId: 'nb:passive.s-form', level: 'B1', title: 's-passive', summary: 'Vi ses.' },
        { atomId: 'nb:passive.impersonal', level: 'C1', title: 'Impersonal passive', summary: '' },
      ],
    },
  ],
};

const fetchMock = vi.fn();
const puts: Array<{ url: string; body: unknown }> = [];

function renderPanel(targets: ExerciseTargets = TARGETS, props: { level?: string } = {}) {
  puts.length = 0;
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const href = String(url);
    if ((init?.method ?? 'GET') === 'PUT') {
      puts.push({ url: href, body: JSON.parse(String(init?.body)) });
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (href.split('?')[0]!.endsWith('/targets')) {
      return Promise.resolve(new Response(JSON.stringify(targets), { status: 200 }));
    }
    if (href.endsWith('/target-suggestions')) {
      return Promise.resolve(new Response(JSON.stringify(SUGGESTIONS), { status: 200 }));
    }
    if (href.startsWith('/api/content/grammar-catalog')) {
      return Promise.resolve(new Response(JSON.stringify(CATALOG), { status: 200 }));
    }
    if (href.endsWith('/texts')) {
      return Promise.resolve(new Response(JSON.stringify(textLinks), { status: 200 }));
    }
    if (href.endsWith('/grammar-rules')) {
      return Promise.resolve(new Response(JSON.stringify(ruleLinks), { status: 200 }));
    }
    // The rule pool, and the atoms of each rule in it.
    return Promise.resolve(new Response('[]', { status: 200 }));
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <ExerciseTargetsPanel exerciseId="ex-1" language="nb" {...props} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup() };
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  textLinks = [];
  ruleLinks = [];
  vi.clearAllMocks();
});

const NOTHING_ADDRESSED: ExerciseTargets = {
  ...TARGETS,
  items: [{ itemKey: null, label: null, targets: [] }],
};

describe('ExerciseTargetsPanel', () => {
  /** A question about a text examines no rule, so no empty field asks to be filled. */
  it('keeps grammar folded for an exercise written to a text', async () => {
    textLinks = [{ lessonId: 'lesson-1', title: 'Butikken', kind: 'text' }];
    const { user } = renderPanel(NOTHING_ADDRESSED);

    await user.click(await screen.findByRole('button', { name: 'Also tests grammar?' }));

    expect(await screen.findByText('The exercise as a whole')).toBeInTheDocument();
  });

  it('says that a rule learns nothing from an exercise with no atom', async () => {
    ruleLinks = [{ ruleId: 'rule-1', title: 'Passiv' }];
    renderPanel(NOTHING_ADDRESSED);

    expect(await screen.findByText(/will not change what the learner knows/i)).toBeInTheDocument();
  });

  /** The unaddressed gap is the one worth seeing — it is the work left to do. */
  it('lists every item, including the ones that say nothing about themselves', async () => {
    renderPanel();

    expect(await screen.findByText('G1 — huset')).toBeInTheDocument();
    expect(screen.getByText('G2 — bøkene')).toBeInTheDocument();
    expect(screen.getByText(/says nothing about itself yet/i)).toBeInTheDocument();
  });

  /** A target silently dropped leaves an author believing a gap is covered. */
  it('reports a target whose gap has been edited away', async () => {
    renderPanel();

    expect(await screen.findByText(/the gap this addressed is gone/i)).toBeInTheDocument();
  });

  it('sends the whole statement when a suggestion is accepted', async () => {
    const { user } = renderPanel();

    await user.click(await screen.findByRole('button', { name: /bok/ }));

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]?.body).toEqual({
      itemKey: 's1#9',
      targets: [{ atomType: 'vocabulary_item', atomId: 'word-2', role: 'context' }],
    });
  });

  /** Replaces, never appends: the statement is "this gap is about these atoms". */
  it('keeps the targets already on the item when another is added', async () => {
    const { user } = renderPanel({
      ...TARGETS,
      items: [
        {
          ...TARGETS.items[0]!,
          itemKey: 's1#9',
          label: 'G2 — bøkene',
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: /bok/ }));

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]?.body).toEqual({
      itemKey: 's1#9',
      targets: [
        { atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'focus' },
        { atomType: 'vocabulary_item', atomId: 'word-2', role: 'context' },
      ],
    });
  });

  it('switches a role in place rather than making the author retype the target', async () => {
    const { user } = renderPanel();

    await user.click(
      await screen.findByRole('button', { name: /switch the role of definite singular/i }),
    );

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]?.body).toEqual({
      itemKey: 's1#5',
      targets: [{ atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'context' }],
    });
  });

  /** The one actionable sentence when the suggester has nothing to offer. */
  it('names the rules nobody has cut into atoms yet', async () => {
    renderPanel();

    expect(await screen.findByText(/nobody has cut into atoms yet: Passiv/i)).toBeInTheDocument();
  });

  /** A template graded as a whole has one row, and an exercise in no rule has the catalogue. */
  it('addresses the whole exercise straight from the catalogue', async () => {
    const { user } = renderPanel(
      { ...TARGETS, addressable: false, items: [{ itemKey: null, label: null, targets: [] }] },
      { level: 'B1' },
    );

    await user.click(await screen.findByRole('button', { name: /add an atom: .*whole/i }));
    await user.click(await screen.findByText('Passive'));
    await user.click(screen.getByRole('button', { name: /s-passive/ }));

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]?.body).toEqual({
      itemKey: null,
      targets: [{ atomType: 'grammar_rule_atom', atomId: 'nb:passive.s-form', role: 'focus' }],
    });
  });

  /** Advice, not a gate: higher atoms are folded away until asked for. */
  it('shows atoms above the material only on request', async () => {
    const { user } = renderPanel(TARGETS, { level: 'B1' });

    await user.click(await screen.findByRole('button', { name: /add an atom: G2/i }));
    await user.click(await screen.findByText('Passive'));
    expect(screen.queryByText('Impersonal passive')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show above B1' }));
    expect(screen.getByText('Impersonal passive')).toBeInTheDocument();
  });

  it('flags an atom two levels or more above the material', async () => {
    renderPanel(
      {
        ...TARGETS,
        items: [
          {
            ...TARGETS.items[0]!,
            targets: [{ ...TARGETS.items[0]!.targets[0]!, atomId: 'nb:passive.impersonal' }],
          },
        ],
      },
      { level: 'A2' },
    );

    expect(await screen.findByText(/usually introduced at C1/i)).toBeInTheDocument();
  });
});
