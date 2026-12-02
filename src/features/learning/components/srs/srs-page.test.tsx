import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

// The localised `Link` wants the app's routing context; these tests are about what is listed.
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { useSrsSessionStore } from '../../stores/srs-session-store';
import type { SrsDueResponse, SrsDueExercise } from '../../types';
import { SrsPage } from './srs-page';

const WORD = {
  id: 'w-1',
  userId: 'u1',
  contentType: 'VOCABULARY_WORD' as const,
  contentId: 'item-1',
  state: 'REVIEW' as const,
  dueAt: '2026-12-01T09:00:00.000Z',
  stability: 3,
  difficulty: 5,
  scheduledDays: 2,
  reps: 2,
  lapses: 0,
  lastReviewedAt: null,
  createdAt: '2026-11-20T08:00:00.000Z',
  updatedAt: '2026-11-30T08:00:00.000Z',
  predicted: [],
  front: {
    word: 'hus',
    partOfSpeech: 'noun',
    ipaTranscription: null,
    audioMediaId: null,
    listId: 'l1',
  },
  back: null,
};

const FAMILIEN: SrsDueExercise = {
  exerciseId: 'ex-1',
  title: 'Familien',
  dueAt: '2026-12-01T08:00:00.000Z',
};
const UNTITLED: SrsDueExercise = {
  exerciseId: 'ex-2',
  title: null,
  dueAt: '2026-12-02T08:00:00.000Z',
};

const fetchMock = vi.fn();

function queue(body: Partial<SrsDueResponse>) {
  const full: SrsDueResponse = {
    cards: [],
    reviewedToday: 0,
    dailyLimit: 200,
    streakDays: 0,
    dueCount: 0,
    wordsDue: 0,
    exercises: [],
    ...body,
  };
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(full), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages} timeZone="UTC">
        <SrsPage />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  useSrsSessionStore.getState().reset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SrsPage (plan 96, П-17)', () => {
  it('lists exercises without a session button when only exercises are due — no white screen', async () => {
    queue({ dueCount: 2, wordsDue: 0, exercises: [FAMILIEN, UNTITLED] });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: '2 exercises to repeat' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Familien/ })).toHaveAttribute(
      'href',
      '/student/exercises/ex-1',
    );
    expect(screen.getByRole('link', { name: /Untitled exercise/ })).toHaveAttribute(
      'href',
      '/student/exercises/ex-2',
    );
    expect(screen.getByText('No words are due right now.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start review' })).not.toBeInTheDocument();
  });

  it('counts the session by its words and lists the exercises beside it', async () => {
    queue({ cards: [WORD], dueCount: 2, wordsDue: 1, exercises: [FAMILIEN] });
    renderPage();

    // The session promises the one word it holds, not the exercise beside it.
    expect(await screen.findByText('1 card due today')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start review' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1 exercise to repeat' })).toBeInTheDocument();
  });

  it('is caught up only when neither words nor exercises are due', async () => {
    queue({});
    renderPage();

    expect(await screen.findByText(enMessages.Srs.entry.caughtUp.title)).toBeInTheDocument();
  });

  it('asks for the exercises by name', async () => {
    queue({});
    renderPage();

    await screen.findByText(enMessages.Srs.entry.caughtUp.title);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('titles=1');
  });
});
