// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RefreshOutcome } from '@/lib/auth/refresh';
import { server } from '@/test/msw/server';

const attemptRefresh = vi.fn<() => Promise<RefreshOutcome>>();
vi.mock('@/lib/auth/refresh', () => ({ attemptRefresh: () => attemptRefresh() }));

const { serverFetch } = await import('./server-fetcher');

describe('serverFetch after a 401', () => {
  let calls = 0;

  beforeEach(() => {
    calls = 0;
    server.use(
      http.get('http://profile.test/api/v1/me', () => {
        calls++;
        return calls === 1
          ? HttpResponse.json({}, { status: 401 })
          : HttpResponse.json({ id: '1' });
      }),
    );
  });

  it('sends the request again once the session is renewed', async () => {
    attemptRefresh.mockResolvedValue('refreshed');
    await expect(serverFetch({ service: 'profile', path: '/me' })).resolves.toEqual({ id: '1' });
  });

  it('reports a sign-out when the session is refused', async () => {
    attemptRefresh.mockResolvedValue('refused');
    await expect(serverFetch({ service: 'profile', path: '/me' })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    expect(calls).toBe(1);
  });

  it('reports an outage, not a sign-out, when the auth service does not answer (1.8-224)', async () => {
    attemptRefresh.mockResolvedValue('unavailable');
    await expect(serverFetch({ service: 'profile', path: '/me' })).rejects.toMatchObject({
      code: 'upstream_unavailable',
    });
    expect(calls).toBe(1);
  });
});
