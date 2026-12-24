// @vitest-environment node

import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/features/student/api/get-my-courses', () => ({ getMyCourses: vi.fn() }));
vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));
vi.mock('@/lib/env', () => ({
  env: {
    CONTENT_SERVICE_INTERNAL_URL: 'http://content:3000',
    INTERNAL_SERVICE_TOKEN: 'internal-token',
  },
}));

const { getReviewsSummary } = await import('./get-reviews-summary');
import { getMyCourses } from '@/features/student/api/get-my-courses';
import { serverFetch } from '@/lib/api/server-fetcher';
import type { StudentCourse } from '@/features/student/types';

const USER_ID = 'student-1';
const NOW = new Date('2026-07-20T12:00:00.000Z');

function course(overrides: Partial<StudentCourse> = {}): StudentCourse {
  return {
    containerId: 'course-nb',
    title: 'Norsk B1',
    targetLanguage: 'no',
    level: 'B1',
    source: 'self',
    school: null,
    started: true,
    progressPercent: 40,
    completedItems: 4,
    totalItems: 10,
    lastAccessedAt: null,
    nextItemId: null,
    nextItemTitle: null,
    ...overrides,
  };
}

function card(contentType: string, contentId: string, dueAt: string) {
  return { id: `card-${contentId}`, contentType, contentId, dueAt };
}

/**
 * Routes each upstream call by path so tests describe the world rather than a
 * call order — the aggregator fans out in parallel and reorders freely.
 */
function mockUpstream(routes: {
  due?: unknown;
  stats?: unknown;
  leafItems?: Record<string, unknown>;
  /** item id → the list it sits in, as content-service answers. */
  wordLists?: Record<string, string>;
}) {
  vi.mocked(serverFetch).mockImplementation(async (opts: { path: string; body?: unknown }) => {
    if (opts.path === '/srs/due') return routes.due ?? { cards: [] };
    if (opts.path === '/srs/stats/me') return routes.stats ?? null;

    const leaf = /^\/internal\/containers\/(.+)\/leaf-items$/.exec(opts.path);
    if (leaf?.[1]) return routes.leafItems?.[leaf[1]] ?? [];

    if (opts.path === '/internal/vocabulary-items/batch-display') {
      const { vocabularyItemIds } = opts.body as { vocabularyItemIds: string[] };
      return vocabularyItemIds.flatMap((itemId) => {
        const listId = routes.wordLists?.[itemId];
        return listId ? [{ itemId, listId }] : [];
      });
    }

    throw new Error(`unexpected path ${opts.path}`);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.mocked(getMyCourses).mockReset();
  vi.mocked(serverFetch).mockReset();
});

describe('getReviewsSummary', () => {
  it('returns an empty summary when nothing is due', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({ due: { cards: [] } });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.totalDue).toBe(0);
    expect(summary.breakdown).toEqual([]);
    // No backlog means no reason to walk the course structure at all.
    const paths = vi
      .mocked(serverFetch)
      .mock.calls.map(([opts]) => (opts as { path: string }).path);
    expect(paths.sort()).toEqual(['/srs/due', '/srs/stats/me']);
  });

  it('attributes exercise and vocabulary cards to their course as separate rows', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: {
        cards: [
          card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z'),
          card('EXERCISE', 'ex-2', '2026-07-20T08:00:00.000Z'),
          card('VOCABULARY_WORD', 'word-1', '2026-07-20T09:00:00.000Z'),
        ],
      },
      leafItems: {
        'course-nb': [
          { type: 'EXERCISE', id: 'ex-1' },
          { type: 'EXERCISE', id: 'ex-2' },
          { type: 'VOCABULARY_LIST', id: 'list-1' },
          { type: 'LESSON', id: 'lesson-1' },
        ],
      },
      wordLists: { 'word-1': 'list-1' },
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.totalDue).toBe(3);
    expect(summary.byKind).toEqual({ exercise: 2, vocabulary_word: 1 });
    expect(summary.unattributedDue).toBe(0);
    expect(summary.breakdown).toEqual([
      {
        courseId: 'course-nb',
        courseTitle: 'Norsk B1',
        language: 'no',
        level: 'B1',
        kind: 'exercise',
        dueCount: 2,
      },
      {
        courseId: 'course-nb',
        courseTitle: 'Norsk B1',
        language: 'no',
        level: 'B1',
        kind: 'vocabulary_word',
        dueCount: 1,
      },
    ]);
  });

  it('counts what it cannot place in a course instead of dropping it', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: {
        cards: [
          card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z'),
          card('EXERCISE', 'orphan', '2026-07-20T08:00:00.000Z'),
          card('SOMETHING_NEW', 'ex-1', '2026-07-20T08:00:00.000Z'),
        ],
      },
      leafItems: { 'course-nb': [{ type: 'EXERCISE', id: 'ex-1' }] },
    });

    const summary = await getReviewsSummary(USER_ID);

    // A kind the web cannot open is not promised at all (plan 96, П-17); an exercise outside
    // the learner's courses still opens on its own page, so it is counted, unplaced.
    expect(summary.totalDue).toBe(2);
    expect(summary.unattributedDue).toBe(1);
    expect(summary.breakdown.reduce((n, r) => n + r.dueCount, 0) + summary.unattributedDue).toBe(2);
  });

  it('places gap cards with their exercise and counts the exercise once (plan 96, П-17)', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: {
        cards: [
          card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z'),
          card('EXERCISE_GAP', 'ex-1#p1', '2026-07-20T08:00:00.000Z'),
          card('EXERCISE_GAP', 'ex-2#p1', '2026-07-20T08:00:00.000Z'),
          card('EXERCISE_GAP', 'ex-2#p2', '2026-07-20T08:00:00.000Z'),
        ],
      },
      leafItems: {
        'course-nb': [
          { type: 'EXERCISE', id: 'ex-1' },
          { type: 'EXERCISE', id: 'ex-2' },
        ],
      },
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.totalDue).toBe(2);
    expect(summary.byKind).toEqual({ exercise: 2, vocabulary_word: 0 });
    expect(summary.unattributedDue).toBe(0);
    expect(summary.breakdown).toEqual([expect.objectContaining({ kind: 'exercise', dueCount: 2 })]);
  });

  // learning-service refuses `limit` above 100 with a 400, which emptied the screen.
  it('asks the due queue for no more than its ceiling of 100 cards', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({ due: { cards: [] } });

    await getReviewsSummary(USER_ID);

    const due = vi
      .mocked(serverFetch)
      .mock.calls.map(([opts]) => opts as { path: string; query?: { limit?: string } })
      .find((opts) => opts.path === '/srs/due');
    expect(Number(due?.query?.limit)).toBeLessThanOrEqual(100);
  });

  it('takes the backlog from the stats and counts what lies beyond the sample as unattributed', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: { cards: [card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z')] },
      stats: { dueNowCount: 140 },
      leafItems: { 'course-nb': [{ type: 'EXERCISE', id: 'ex-1' }] },
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.totalDue).toBe(140);
    expect(summary.unattributedDue).toBe(139);
    expect(summary.breakdown.reduce((n, r) => n + r.dueCount, 0) + summary.unattributedDue).toBe(
      140,
    );
  });

  it('keeps the sample size when the stats are unreachable', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: { cards: [card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z')] },
      leafItems: { 'course-nb': [{ type: 'EXERCISE', id: 'ex-1' }] },
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.totalDue).toBe(1);
    expect(summary.unattributedDue).toBe(0);
  });

  it('counts only cards that came due before today as overdue', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: {
        cards: [
          card('EXERCISE', 'ex-1', '2026-07-18T22:00:00.000Z'),
          card('EXERCISE', 'ex-2', '2026-07-20T06:00:00.000Z'),
        ],
      },
      leafItems: {
        'course-nb': [
          { type: 'EXERCISE', id: 'ex-1' },
          { type: 'EXERCISE', id: 'ex-2' },
        ],
      },
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.overdueCount).toBe(1);
  });

  it('does not ask for word lists when no word cards are due', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    mockUpstream({
      due: { cards: [card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z')] },
      leafItems: {
        'course-nb': [
          { type: 'EXERCISE', id: 'ex-1' },
          { type: 'VOCABULARY_LIST', id: 'list-1' },
        ],
      },
    });

    await getReviewsSummary(USER_ID);

    const paths = vi
      .mocked(serverFetch)
      .mock.calls.map(([opts]) => (opts as { path: string }).path);
    expect(paths).not.toContain('/internal/vocabulary-items/batch-display');
  });

  // 1.8-201: one request per list of every course ran into the gateway's rate limit.
  it('places words with one call however many lists the courses hold', async () => {
    const lists = (prefix: string) =>
      Array.from({ length: 40 }, (_, i) => ({ type: 'VOCABULARY_LIST', id: `${prefix}-${i}` }));
    vi.mocked(getMyCourses).mockResolvedValue([
      course(),
      course({ containerId: 'course-it', title: 'Norsk IT' }),
    ]);
    mockUpstream({
      due: {
        cards: [
          card('VOCABULARY_WORD', 'word-1', '2026-07-20T08:00:00.000Z'),
          card('VOCABULARY_WORD', 'word-2', '2026-07-20T08:00:00.000Z'),
          card('VOCABULARY_WORD', 'my-word', '2026-07-20T08:00:00.000Z'),
        ],
      },
      leafItems: { 'course-nb': lists('nb'), 'course-it': lists('it') },
      wordLists: { 'word-1': 'nb-39', 'word-2': 'it-39', 'my-word': 'personal' },
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.breakdown.map((r) => [r.courseId, r.dueCount])).toEqual([
      ['course-nb', 1],
      ['course-it', 1],
    ]);
    expect(summary.unattributedDue).toBe(1);
    // due, stats, one walk per course, one word lookup.
    expect(serverFetch).toHaveBeenCalledTimes(5);
  });

  it('degrades to unattributed rather than failing when the course walk errors', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    vi.mocked(serverFetch).mockImplementation(async (opts: { path: string; body?: unknown }) => {
      if (opts.path === '/srs/due') {
        return { cards: [card('EXERCISE', 'ex-1', '2026-07-20T08:00:00.000Z')] };
      }
      throw new Error('content-service down');
    });

    const summary = await getReviewsSummary(USER_ID);

    expect(summary.totalDue).toBe(1);
    expect(summary.unattributedDue).toBe(1);
    expect(summary.breakdown).toEqual([]);
  });

  it('returns an empty summary when the due queue is unreachable', async () => {
    vi.mocked(getMyCourses).mockResolvedValue([course()]);
    vi.mocked(serverFetch).mockRejectedValue(new Error('learning-service down'));

    await expect(getReviewsSummary(USER_ID)).resolves.toMatchObject({ totalDue: 0 });
  });
});
