// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));

const { GET } = await import('./route');
import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';

const PARAMS = { params: Promise.resolve({ listId: 'list-1' }) };
const request = () => new NextRequest('http://localhost/api/content/vocabulary-lists/list-1');

describe('GET /api/content/vocabulary-lists/[listId]', () => {
  it.each([
    ['not_found', 404],
    ['forbidden', 403],
    ['unauthenticated', 401],
  ] as const)('content %s → %i, not an outage (plan 91, 1.8-22)', async (code, status) => {
    vi.mocked(serverFetch).mockRejectedValueOnce(new AppError(code, 'refused'));
    const res = await GET(request(), PARAMS);
    expect(res.status).toBe(status);
  });

  it('returns 502 on upstream failure', async () => {
    vi.mocked(serverFetch).mockRejectedValueOnce(new Error('network error'));
    const res = await GET(request(), PARAMS);
    expect(res.status).toBe(502);
  });
});
