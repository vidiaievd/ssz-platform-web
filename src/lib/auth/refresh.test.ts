// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';

const mockCookieGet = vi.fn((_: string) => undefined as { value: string } | undefined);
const mockCookieSet = vi.fn();
const mockCookieDelete = vi.fn();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: mockCookieGet,
    set: mockCookieSet,
    delete: mockCookieDelete,
  }),
  headers: async () => new Headers(),
}));

const { attemptRefresh } = await import('./refresh');

const TOKENS = {
  accessToken: 'new-access',
  refreshToken: 'new-refresh',
  accessTokenExpiresAt: '',
  refreshTokenExpiresAt: '',
};

function withRefreshToken() {
  mockCookieGet.mockImplementation((name) =>
    name === 'ssz_rt' ? { value: 'valid-refresh-token' } : undefined,
  );
}

describe('attemptRefresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // `clearAllMocks` clears calls but keeps implementations, and one test below makes
    // the cookie store throw the way a Server Component render does.
    mockCookieSet.mockImplementation(() => undefined);
  });

  it('refuses and clears cookies when no refresh token', async () => {
    mockCookieGet.mockReturnValue(undefined);

    const result = await attemptRefresh();

    expect(result).toBe('refused');
    expect(mockCookieDelete).toHaveBeenCalled();
    expect(mockCookieSet).not.toHaveBeenCalled();
  });

  it('does not rotate where the new pair could not be stored', async () => {
    /*
      A Server Component render: `cookies().set` throws there. The rotation must not
      happen at all — a token revoked on the server and lost on the way back is presented
      again on the next request, which auth-service reads as theft and answers by killing
      every session the user has (found live 06.09.2026).
    */
    withRefreshToken();
    mockCookieSet.mockImplementation(() => {
      throw new Error('Cookies can only be modified in a Server Action or Route Handler');
    });
    let asked = false;
    server.use(
      http.post('http://auth.test/api/v1/auth/refresh', () => {
        asked = true;
        return HttpResponse.json(TOKENS);
      }),
    );

    const result = await attemptRefresh();

    expect(result).toBe('refused');
    expect(asked).toBe(false);
  });

  it('rotates cookies on a successful refresh', async () => {
    withRefreshToken();
    server.use(http.post('http://auth.test/api/v1/auth/refresh', () => HttpResponse.json(TOKENS)));

    const result = await attemptRefresh();

    expect(result).toBe('refreshed');
    expect(mockCookieSet).toHaveBeenCalledWith('ssz_at', 'new-access', expect.any(Object));
    expect(mockCookieSet).toHaveBeenCalledWith('ssz_rt', 'new-refresh', expect.any(Object));
  });

  it('refuses and clears cookies when the Auth Service rejects the token', async () => {
    withRefreshToken();
    server.use(
      http.post('http://auth.test/api/v1/auth/refresh', () =>
        HttpResponse.json({ title: 'Unauthorized' }, { status: 401 }),
      ),
    );

    const result = await attemptRefresh();

    expect(result).toBe('refused');
    expect(mockCookieDelete).toHaveBeenCalled();
    // The probe rewrites the refresh cookie with the value it already had; no new pair
    // was written, which is what a rejected refresh must leave behind.
    expect(mockCookieSet).not.toHaveBeenCalledWith('ssz_at', expect.anything(), expect.anything());
    expect(mockCookieSet).not.toHaveBeenCalledWith('ssz_rt', 'new-refresh', expect.anything());
  });

  it('fires only one HTTP request when called concurrently', async () => {
    withRefreshToken();
    let callCount = 0;
    server.use(
      http.post('http://auth.test/api/v1/auth/refresh', () => {
        callCount++;
        return HttpResponse.json(TOKENS);
      }),
    );

    const [r1, r2, r3] = await Promise.all([attemptRefresh(), attemptRefresh(), attemptRefresh()]);

    expect(callCount).toBe(1);
    expect(r1).toBe('refreshed');
    expect(r2).toBe('refreshed');
    expect(r3).toBe('refreshed');
  });

  // ── An auth service that does not answer (plan 91, 1.8-224) ─────────────────

  it.each([500, 502, 503, 429])('keeps the session when the answer is %i', async (status) => {
    withRefreshToken();
    server.use(
      http.post('http://auth.test/api/v1/auth/refresh', () => HttpResponse.json({}, { status })),
    );

    expect(await attemptRefresh()).toBe('unavailable');
    expect(mockCookieDelete).not.toHaveBeenCalled();
  });

  it('keeps the session when the connection breaks', async () => {
    withRefreshToken();
    server.use(http.post('http://auth.test/api/v1/auth/refresh', () => HttpResponse.error()));

    expect(await attemptRefresh()).toBe('unavailable');
    expect(mockCookieDelete).not.toHaveBeenCalled();
  });

  it('asks again after an outage', async () => {
    withRefreshToken();
    server.use(http.post('http://auth.test/api/v1/auth/refresh', () => HttpResponse.error()));
    await attemptRefresh();
    server.use(http.post('http://auth.test/api/v1/auth/refresh', () => HttpResponse.json(TOKENS)));

    expect(await attemptRefresh()).toBe('refreshed');
  });

  // ── Several requests at once (plan 91, 1.8-225) ─────────────────────────────

  it('writes the cookies of every request that shared the exchange', async () => {
    withRefreshToken();
    server.use(http.post('http://auth.test/api/v1/auth/refresh', () => HttpResponse.json(TOKENS)));

    await Promise.all([attemptRefresh(), attemptRefresh()]);

    const written = mockCookieSet.mock.calls.filter(
      ([name, value]) => name === 'ssz_at' && value === 'new-access',
    );
    expect(written).toHaveLength(2);
  });

  it('gives two users refreshing at once their own sessions', async () => {
    const users = ['anna', 'bohdan'];
    let reads = 0;
    // The first two reads are the two callers' tokens; what the probe reads later is ignored.
    mockCookieGet.mockImplementation((name) =>
      name === 'ssz_rt' ? { value: users[reads++ % users.length]! } : undefined,
    );
    const asked: string[] = [];
    server.use(
      http.post('http://auth.test/api/v1/auth/refresh', async ({ request }) => {
        const { refreshToken } = (await request.json()) as { refreshToken: string };
        asked.push(refreshToken);
        return HttpResponse.json({
          ...TOKENS,
          accessToken: `access-${refreshToken}`,
          refreshToken: `refresh-${refreshToken}`,
        });
      }),
    );

    const results = await Promise.all(users.map(() => attemptRefresh()));

    expect(results).toEqual(['refreshed', 'refreshed']);
    expect(asked.toSorted()).toEqual(users);
    for (const user of users) {
      expect(mockCookieSet).toHaveBeenCalledWith('ssz_at', `access-${user}`, expect.any(Object));
    }
  });
});
