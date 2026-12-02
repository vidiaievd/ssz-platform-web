// @vitest-environment node

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));

const { GET } = await import('./route');
import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import type { SrsCard, SrsStats } from '@/features/learning/types';

const MOCK_CARD: SrsCard = {
  id: 'card-1',
  userId: 'user-1',
  contentType: 'VOCABULARY_WORD',
  contentId: 'item-1',
  state: 'REVIEW',
  dueAt: '2026-07-27T08:00:00.000Z',
  stability: 5,
  difficulty: 5,
  scheduledDays: 3,
  reps: 2,
  lapses: 0,
  lastReviewedAt: null,
  createdAt: '2026-07-20T08:00:00.000Z',
  updatedAt: '2026-07-24T08:00:00.000Z',
  predicted: [
    { rating: 'AGAIN', scheduledDays: 0, label: '5 min' },
    { rating: 'GOOD', scheduledDays: 3, label: '3 days' },
  ],
  front: {
    word: 'sykepleier',
    partOfSpeech: 'noun',
    ipaTranscription: null,
    audioMediaId: null,
    listId: 'list-1',
  },
  back: {
    translation: 'nurse',
    alternativeTranslations: [],
    definition: null,
    usageNotes: null,
    translationLanguage: 'en',
    fallbackUsed: false,
    immersionMode: false,
    examples: [{ text: 'Hun er sykepleier.', translation: 'She is a nurse.', audioMediaId: null }],
  },
};

/** learning-service's `/srs/due` envelope — it has no `dueCount` field. */
const MOCK_UPSTREAM = {
  dailyLimit: 20,
  reviewedToday: 3,
  streakDays: 4,
  cards: [MOCK_CARD],
};

const MOCK_STATS: SrsStats = {
  newCount: 5,
  learningCount: 2,
  reviewCount: 30,
  relearningCount: 1,
  suspendedCount: 0,
  dueNowCount: 42,
  reviewedTodayCount: 3,
};

/** Resolves each upstream call by the path the route asked for. */
function mockUpstream(overrides: { due?: unknown; stats?: unknown } = {}) {
  vi.mocked(serverFetch).mockImplementation(async (opts) =>
    opts?.path === '/srs/stats/me'
      ? (overrides.stats ?? MOCK_STATS)
      : (overrides.due ?? MOCK_UPSTREAM),
  );
}

function makeRequest(query = '') {
  return new NextRequest(`http://localhost/api/learning/srs/due${query}`);
}

beforeEach(() => vi.mocked(serverFetch).mockReset());

describe('GET /api/learning/srs/due', () => {
  it('counts what lies beyond the sample by /srs/stats/me', async () => {
    mockUpstream();

    const res = await GET(makeRequest());

    expect(res.status).toBe(200);
    // One word in the sample, 42 actually due — the other 41 are known by count only.
    expect(await res.json()).toEqual({
      ...MOCK_UPSTREAM,
      dueCount: 42,
      wordsDue: 1,
      exercises: [],
    });
  });

  // Plan 96, П-17 (1.8-29): with 20 the 21st card fell off the session.
  it('requests the queue with the full page of 100 and the language', async () => {
    mockUpstream();

    await GET(makeRequest());

    expect(serverFetch).toHaveBeenCalledWith({
      service: 'progress',
      path: '/srs/due',
      query: { limit: 100, language: 'en', includeExamples: true },
    });
  });

  it('counts an exercise once, its gaps folded in, and a word only with its text', async () => {
    const exercise = { ...MOCK_CARD, contentType: 'EXERCISE' as const, front: null, back: null };
    mockUpstream({
      due: {
        ...MOCK_UPSTREAM,
        cards: [
          MOCK_CARD,
          { ...MOCK_CARD, id: 'w-2', contentId: 'item-2', front: null },
          { ...exercise, id: 'e-1', contentId: 'ex-1', dueAt: '2026-07-27T09:00:00.000Z' },
          { ...exercise, id: 'g-1', contentType: 'EXERCISE_GAP', contentId: 'ex-1#p1' },
          { ...exercise, id: 'g-2', contentType: 'EXERCISE_GAP', contentId: 'ex-2#p1' },
        ],
      },
      stats: { ...MOCK_STATS, dueNowCount: 5 },
    });

    const body = await (await GET(makeRequest())).json();

    expect(body).toMatchObject({
      dueCount: 3,
      wordsDue: 1,
      exercises: [
        { exerciseId: 'ex-1', title: null, dueAt: '2026-07-27T08:00:00.000Z' },
        { exerciseId: 'ex-2', title: null, dueAt: '2026-07-27T08:00:00.000Z' },
      ],
    });
    // No titles asked for — no content reads.
    expect(
      vi.mocked(serverFetch).mock.calls.some(([o]) => o?.path?.startsWith('/exercises/')),
    ).toBe(false);
  });

  it('names the exercises when asked, and a title it cannot read costs only the name', async () => {
    const exercise = { ...MOCK_CARD, contentType: 'EXERCISE' as const, front: null, back: null };
    vi.mocked(serverFetch).mockImplementation(async (opts) => {
      if (opts?.path === '/srs/stats/me') return { ...MOCK_STATS, dueNowCount: 2 };
      if (opts?.path === '/exercises/ex-1/display') return { title: 'Familien' };
      if (opts?.path === '/exercises/ex-2/display') throw new Error('403');
      return {
        ...MOCK_UPSTREAM,
        cards: [
          { ...exercise, contentId: 'ex-1' },
          { ...exercise, contentType: 'EXERCISE_GAP', contentId: 'ex-2#p1' },
        ],
      };
    });

    const body = await (await GET(makeRequest('?titles=1&language=ru'))).json();

    expect(body.exercises.map((e: { title: string | null }) => e.title)).toEqual([
      'Familien',
      null,
    ]);
    // The display read: the instruction in the learner's language, no answers.
    expect(serverFetch).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/exercises/ex-1/display', query: { lang: 'ru' } }),
    );
  });

  it('names an untitled exercise by the first line of its instruction', async () => {
    const exercise = { ...MOCK_CARD, contentType: 'EXERCISE' as const, front: null, back: null };
    const long = `Выберите ${'очень '.repeat(30)}правильный союз.`;
    vi.mocked(serverFetch).mockImplementation(async (opts) => {
      if (opts?.path === '/srs/stats/me') return { ...MOCK_STATS, dueNowCount: 3 };
      if (opts?.path === '/exercises/ex-1/display')
        return {
          title: null,
          instructions: [{ instructionText: '  «da» или «når»?\nОбратите внимание на время.' }],
        };
      if (opts?.path === '/exercises/ex-2/display')
        return { title: '', instructions: [{ instructionText: long }] };
      if (opts?.path === '/exercises/ex-3/display') return { title: null, instructions: [] };
      return {
        ...MOCK_UPSTREAM,
        cards: ['ex-1', 'ex-2', 'ex-3'].map((contentId) => ({ ...exercise, contentId })),
      };
    });

    const body = await (await GET(makeRequest('?titles=1'))).json();
    const [first, second, third] = body.exercises.map((e: { title: string | null }) => e.title);

    expect(first).toBe('«da» или «når»?');
    expect(second).toHaveLength(120);
    expect(second.endsWith('…')).toBe(true);
    expect(third).toBeNull();
  });

  it('forwards the requested language and caps the limit at the server maximum', async () => {
    mockUpstream();

    await GET(makeRequest('?limit=500&language=ru'));

    expect(serverFetch).toHaveBeenCalledWith({
      service: 'progress',
      path: '/srs/due',
      query: { limit: 100, language: 'ru', includeExamples: true },
    });
  });

  it('reports zero due when the backlog is empty', async () => {
    mockUpstream({
      due: { ...MOCK_UPSTREAM, cards: [] },
      stats: { ...MOCK_STATS, dueNowCount: 0 },
    });

    const res = await GET(makeRequest());

    expect(await res.json()).toMatchObject({ dueCount: 0, cards: [] });
  });

  it('returns 401 on unauthenticated error', async () => {
    mockUpstream();
    vi.mocked(serverFetch).mockRejectedValueOnce(
      new AppError('unauthenticated', 'Not authenticated'),
    );
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
  });

  it('returns 502 on upstream failure', async () => {
    mockUpstream();
    vi.mocked(serverFetch).mockRejectedValueOnce(new Error('network error'));
    const res = await GET(makeRequest());
    expect(res.status).toBe(502);
  });
});
