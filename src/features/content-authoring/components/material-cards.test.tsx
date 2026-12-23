import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Container } from '@/features/content/types';
import { enMessages } from '@/lib/i18n/messages';

import type { GrammarExample } from '../types';

// Creating an exercise is the picker's own business, and it reaches server actions.
vi.mock('./new-exercise-button', () => ({ NewExerciseButton: () => null }));

const { TextGrammarCard } = await import('./text-grammar-card');
const { RuleExercisesCard } = await import('./rule-exercises-card');

const fetchMock = vi.fn();
let answers: Record<string, unknown> = {};

const example = (atomId: string, title: string, broken = false): GrammarExample => ({
  atomId,
  catalogAtomId: null,
  title: broken ? null : title,
  level: 'B1',
  broken,
  rules: [],
  places: [{ variantId: 'v', spanId: 's', text: 'åpnes' }],
});

function renderWith(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  answers = {};
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') !== 'GET') {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    const path = url.split('?')[0]!;
    return Promise.resolve(new Response(JSON.stringify(answers[path] ?? []), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('TextGrammarCard', () => {
  const card = <TextGrammarCard lessonId="lesson-1" rules={[]} language="nb" />;

  it('offers no fourth atom', async () => {
    answers['/api/content/lessons/lesson-1/grammar-examples'] = [
      example('a', 'One'),
      example('b', 'Two'),
      example('c', 'Three'),
    ];
    renderWith(card);

    expect(await screen.findByText('3 of 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  });

  it('sends the rest of the list when one is removed, without a removed atom', async () => {
    answers['/api/content/lessons/lesson-1/grammar-examples'] = [
      example('a', 'One'),
      example('b', 'Two'),
      example('c', 'Three', true),
    ];
    const user = renderWith(card);

    await user.click(await screen.findByRole('button', { name: 'Remove «One»' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/content/lessons/lesson-1/grammar-examples',
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ atomIds: ['b'] }) }),
      ),
    );
  });
});

describe('RuleExercisesCard', () => {
  const container = { id: 'module-1', targetLanguage: 'nb' } as Container;

  it('says which atom each pooled exercise examines, or that none is named', async () => {
    answers['/api/content/grammar-rules/rule-1/pool'] = [
      { exerciseId: 'ex-1' },
      { exerciseId: 'ex-2' },
    ];
    answers['/api/content/grammar-rules/rule-1/atoms'] = [{ id: 'atom-1', title: 's-passive' }];
    answers['/api/content/exercises/ex-1/targets'] = {
      items: [{ targets: [{ atomId: 'atom-1' }] }],
    };
    answers['/api/content/exercises/ex-2/targets'] = { items: [{ targets: [] }] };
    renderWith(
      <RuleExercisesCard
        ruleId="rule-1"
        ruleTitle="Passive"
        container={container}
        levelExercises={[]}
        courseExercises={[{ id: 'ex-1', title: 'Butikken', moduleTitle: null }]}
      />,
    );

    expect(await screen.findByText('s-passive')).toBeInTheDocument();
    expect(await screen.findByText('no atom named')).toBeInTheDocument();
    expect(screen.getByText('Butikken')).toBeInTheDocument();
    expect(screen.getByText('An exercise outside this course')).toBeInTheDocument();
  });
});
