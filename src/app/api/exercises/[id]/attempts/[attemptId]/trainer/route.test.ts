// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));

const { GET } = await import('./route');
const { GET: GET_REFERENCE } = await import('./words/[word]/reference/route');
import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';

const WORDS = { language: 'nb', words: [{ itemId: 'p1', word: 'takk', weak: true }] };
const REFERENCE = {
  status: 'ok',
  word: 'blå',
  clipUrl: 'https://media/x.wav',
  durationMs: 600,
  peaks: [1],
};

const params = Promise.resolve({ id: 'ex-1', attemptId: 'att-1' });
const wordParams = Promise.resolve({ id: 'ex-1', attemptId: 'att-1', word: 'blå' });
const wordsRequest = () =>
  new NextRequest('http://localhost/api/exercises/ex-1/attempts/att-1/trainer');
const referenceRequest = (query = '?itemId=p1') =>
  new NextRequest(
    `http://localhost/api/exercises/ex-1/attempts/att-1/trainer/words/bl%C3%A5/reference${query}`,
  );

beforeEach(() => vi.mocked(serverFetch).mockReset());

describe('GET /api/exercises/[id]/attempts/[attemptId]/trainer', () => {
  it('hands the engine’s words back', async () => {
    vi.mocked(serverFetch).mockResolvedValue(WORDS);
    const res = await GET(wordsRequest(), { params });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(WORDS);
    expect(serverFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'exercises',
        path: '/exercises/ex-1/attempts/att-1/trainer',
      }),
    );
  });

  it.each([
    ['forbidden', 403],
    ['not_found', 404],
    ['validation', 422],
    ['upstream_unavailable', 503],
    ['unauthenticated', 401],
    ['unknown', 502],
  ] as const)('maps %s to %i', async (code, status) => {
    vi.mocked(serverFetch).mockRejectedValueOnce(new AppError(code, 'x'));
    expect((await GET(wordsRequest(), { params })).status).toBe(status);
  });
});

describe('GET …/trainer/words/[word]/reference', () => {
  it('asks for the word encoded, with its passage, and waits long enough for a synthesis', async () => {
    vi.mocked(serverFetch).mockResolvedValue(REFERENCE);
    const res = await GET_REFERENCE(referenceRequest(), { params: wordParams });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(REFERENCE);
    expect(serverFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        path: '/exercises/ex-1/attempts/att-1/trainer/words/bl%C3%A5/reference',
        query: { itemId: 'p1' },
        timeoutMs: 30_000,
      }),
    );
  });

  it('refuses without a passage before asking anyone', async () => {
    expect((await GET_REFERENCE(referenceRequest(''), { params: wordParams })).status).toBe(400);
    expect(serverFetch).not.toHaveBeenCalled();
  });

  it('passes «not a word of this passage» on as 422', async () => {
    vi.mocked(serverFetch).mockRejectedValueOnce(new AppError('validation', 'x'));
    expect((await GET_REFERENCE(referenceRequest(), { params: wordParams })).status).toBe(422);
  });
});
