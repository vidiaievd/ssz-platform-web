// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));

const { GET } = await import('./route');
import { serverFetch } from '@/lib/api/server-fetcher';

const params = Promise.resolve({ id: 'ex-1', attemptId: 'att-1' });
const request = () => new NextRequest('http://localhost/api/exercises/ex-1/attempts/att-1/key');

const KEY = {
  templateCode: 'writing_task',
  model: 'Hei!',
  points: [],
  rubric: [
    { id: 'c1', name: 'Content', desc: '', weight: 1, levels: ['a', 'b', 'c', 'd'] },
    { id: 'c2', name: 'Language', desc: '', weight: 1, levels: ['a', 'b', 'c', 'd'] },
  ],
};

const ATTEMPT = {
  status: 'NO_REVIEWER',
  templateCode: 'writing_task',
  key: KEY,
  selfRating: null,
  selfRatedAt: null,
  submittedAnswer: { text: 'not for this card' },
  rubricSnapshot: null,
  advisory: {
    status: 'ready',
    suggestedRating: 'HARD',
    comment: 'Fint.',
    remarks: [],
    marks: [
      { criterionId: 'c2', mark: 1, reason: 'Tenses.' },
      { criterionId: 'c1', mark: 3, reason: 'All there.' },
    ],
  },
};

beforeEach(() => vi.mocked(serverFetch).mockReset());

describe('GET …/key — the advisory review beside the key (plan 91, 1.8-91)', () => {
  it('names an essay’s marks by the key’s rubric when the attempt froze none, and leaks no answer', async () => {
    vi.mocked(serverFetch).mockResolvedValue(ATTEMPT);
    const body = await (await GET(request(), { params })).json();

    expect(body.advisory).toEqual({
      status: 'ready',
      suggestedRating: 'HARD',
      comment: 'Fint.',
      remarks: [],
      marks: [
        { criterionId: 'c1', criterionName: 'Content', mark: 3, reason: 'All there.' },
        { criterionId: 'c2', criterionName: 'Language', mark: 1, reason: 'Tenses.' },
      ],
      speech: null,
      speechMarks: [],
      availableAt: null,
    });
    expect(JSON.stringify(body)).not.toContain('not for this card');
  });

  it('the attempt’s frozen rubric wins over the key’s', async () => {
    vi.mocked(serverFetch).mockResolvedValue({
      ...ATTEMPT,
      rubricSnapshot: { criteria: [{ id: 'c1', name: 'Innhold' }] },
    });
    const body = await (await GET(request(), { params })).json();
    expect(body.advisory.marks[0]).toMatchObject({ criterionId: 'c1', criterionName: 'Innhold' });
  });

  it('none asked for → null', async () => {
    vi.mocked(serverFetch).mockResolvedValue({ ...ATTEMPT, advisory: null });
    const body = await (await GET(request(), { params })).json();
    expect(body.advisory).toBeNull();
  });
});
