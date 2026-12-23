import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import type { ExerciseRuleLink } from '@/features/content/types';

import { ExerciseLinksPanel } from './exercise-links-panel';

const RULES = [
  { id: 'rule-1', title: 'Perfektum', moduleTitle: 'Grammatikk' },
  { id: 'rule-2', title: 'Leddstilling', moduleTitle: 'Grammatikk' },
];

const TEXTS = [{ id: 'lesson-1', title: 'Butikken', moduleTitle: 'Lesetekst' }];

const LINK: ExerciseRuleLink = {
  ruleId: 'rule-1',
  title: 'Perfektum',
  topic: 'VERBS',
  subtopic: 'Presens perfektum',
  difficultyLevel: 'B1',
  weight: 1,
  position: 0,
};

const fetchMock = vi.fn();

function renderPanel(
  links: ExerciseRuleLink[] = [],
  textLinks: { lessonId: string; title: string; kind: string }[] = [],
) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') === 'GET') {
      const body = url.endsWith('/texts') ? textLinks : links;
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    }
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <ExerciseLinksPanel exerciseId="ex-1" rules={RULES} texts={TEXTS} />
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
  vi.clearAllMocks();
});

const openList = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: 'Link' }));

describe('ExerciseLinksPanel', () => {
  it('says that linking to nothing is allowed', async () => {
    renderPanel();

    expect(
      await screen.findByText('Linked to nothing. You can add a link later.'),
    ).toBeInTheDocument();
  });

  it('writes a rule link to the rule’s pool, not into the exercise document', async () => {
    const { user } = renderPanel();
    await openList(user);

    await user.click(screen.getByRole('button', { name: /Perfektum/ }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/content/grammar-rules/rule-1/pool',
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ exerciseId: 'ex-1' }) }),
      ),
    );
  });

  it('writes a text link to the text', async () => {
    const { user } = renderPanel();
    await openList(user);

    await user.click(screen.getByRole('button', { name: /Butikken/ }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/content/lessons/lesson-1/exercises/ex-1',
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
  });

  it('offers only what this exercise is not already linked to', async () => {
    const { user } = renderPanel(
      [LINK],
      [{ lessonId: 'lesson-1', title: 'Butikken', kind: 'text' }],
    );
    await screen.findByRole('button', { name: 'Unlink «Butikken»' });
    await openList(user);

    expect(screen.getByRole('button', { name: /Leddstilling/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Perfektum/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Butikken/ })).not.toBeInTheDocument();
  });

  it('changes how often the queue picks the exercise for one rule', async () => {
    const { user } = renderPanel([LINK]);
    const row = (await screen.findByText('Perfektum')).closest('li')!;

    await user.click(within(row).getByRole('radio', { name: 'Often' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/content/grammar-rules/rule-1/pool/ex-1',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ weight: 2 }) }),
      ),
    );
  });

  it('unlinks a rule and a text', async () => {
    const { user } = renderPanel(
      [LINK],
      [{ lessonId: 'lesson-1', title: 'Butikken', kind: 'text' }],
    );

    await user.click(await screen.findByRole('button', { name: 'Unlink «Perfektum»' }));
    await user.click(screen.getByRole('button', { name: 'Unlink «Butikken»' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/content/grammar-rules/rule-1/pool/ex-1',
        expect.objectContaining({ method: 'DELETE' }),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/content/lessons/lesson-1/exercises/ex-1',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
  });
});
