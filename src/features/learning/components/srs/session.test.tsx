import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

import { useSrsSessionStore } from '../../stores/srs-session-store';
import type { SrsCard } from '../../types';
import { SrsSession } from './session';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function card(id: string, word: string): SrsCard {
  return {
    id,
    userId: 'u1',
    contentType: 'VOCABULARY_WORD',
    contentId: `c-${id}`,
    state: 'LEARNING',
    dueAt: '2026-11-30T09:00:00.000Z',
    stability: 2.3,
    difficulty: 2.1,
    scheduledDays: 0,
    reps: 1,
    lapses: 0,
    lastReviewedAt: null,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    predicted: [
      { rating: 'AGAIN', scheduledDays: 0, label: '< 1 day' },
      { rating: 'HARD', scheduledDays: 0, label: '< 1 day' },
      { rating: 'GOOD', scheduledDays: 2, label: '2 days' },
      { rating: 'EASY', scheduledDays: 21, label: '3 weeks' },
    ],
    front: { word, partOfSpeech: 'noun', ipaTranscription: null, audioMediaId: null, listId: 'l1' },
    back: {
      translation: `${word} (translated)`,
      alternativeTranslations: [],
      definition: null,
      usageNotes: null,
      translationLanguage: 'en',
      fallbackUsed: false,
      immersionMode: false,
      examples: [],
    },
  };
}

const fetchMock = vi.fn();

function renderSession() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages} timeZone="UTC">
        <SrsSession />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  const store = useSrsSessionStore.getState();
  store.reset();
  store.seed({
    cards: [card('a', 'pull request'), card('b', 'forespørsel'), card('c', 'nøktern')],
    dailyLimit: 250,
  });
  store.startSession();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SrsSession', () => {
  it('words the predicted intervals in the interface language', async () => {
    renderSession();
    await userEvent.click(screen.getByRole('button', { name: /show answer/i }));

    expect(screen.getByText('in 2 days')).toBeInTheDocument();
    expect(screen.getByText('in 3 weeks')).toBeInTheDocument();
    expect(screen.getAllByText('later today')).toHaveLength(2);
  });

  it('names the part of speech in the interface language', () => {
    renderSession();

    expect(screen.getByText('Noun')).toBeInTheDocument();
  });

  it('moves on by exactly one card when the review answer is slow', async () => {
    let answer: (value: unknown) => void = () => {};
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    renderSession();
    await userEvent.click(screen.getByRole('button', { name: /show answer/i }));
    await userEvent.click(screen.getByRole('button', { name: /^Good/ }));

    // Well past the old 200 ms optimistic timer: the card must not move yet.
    await act(() => new Promise((r) => setTimeout(r, 400)));
    expect(useSrsSessionStore.getState().index).toBe(0);

    await act(async () => {
      answer({ ok: true, status: 200, json: async () => ({}) });
    });

    await waitFor(() => expect(screen.getByText('forespørsel')).toBeInTheDocument());
    const state = useSrsSessionStore.getState();
    expect(state.index).toBe(1);
    expect(state.reviewedCount).toBe(1);
  });

  it('keeps the card when the review fails, so a retry rates the same card', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });

    renderSession();
    await userEvent.click(screen.getByRole('button', { name: /show answer/i }));
    await userEvent.click(screen.getByRole('button', { name: /^Good/ }));

    await waitFor(() => expect(useSrsSessionStore.getState().ratingError).not.toBeNull());
    const state = useSrsSessionStore.getState();
    expect(state.index).toBe(0);
    expect(state.cardState).toBe('revealed');
    expect(screen.getByText('pull request')).toBeInTheDocument();
  });
});
