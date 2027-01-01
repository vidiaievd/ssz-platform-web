// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RefreshOutcome } from '@/lib/auth/refresh';
import { AppError, SERVICE_UNAVAILABLE_DIGEST, type AppErrorCode } from '@/lib/errors';

const readAccessToken = vi.fn<() => Promise<string | undefined>>();
const attemptRefresh = vi.fn<() => Promise<RefreshOutcome>>();
const serverFetch = vi.fn();

vi.mock('@/lib/auth/cookies', () => ({ readAccessToken: () => readAccessToken() }));
vi.mock('@/lib/auth/refresh', () => ({ attemptRefresh: () => attemptRefresh() }));
vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: () => serverFetch() }));

const { getCurrentUser } = await import('./get-current-user');
const { getCurrentUserOrGuest } = await import('./get-current-user-or-guest');
const { viewerOrOutage } = await import('./viewer-or-outage');

const claims = { sub: 'user-1', email: 'a@b.c', email_verified: true };
const TOKEN = `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;

describe('getCurrentUser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readAccessToken.mockResolvedValue(TOKEN);
    serverFetch.mockResolvedValue({ roles: ['student'] });
  });

  it('reads the user from the token and the auth service', async () => {
    expect(await getCurrentUser()).toMatchObject({ userId: 'user-1', roles: ['student'] });
  });

  it('is nobody when the session is over', async () => {
    serverFetch.mockRejectedValue(new AppError('unauthenticated', 'expired'));
    expect(await getCurrentUser()).toBeNull();

    readAccessToken.mockResolvedValue(undefined);
    attemptRefresh.mockResolvedValue('refused');
    expect(await getCurrentUser()).toBeNull();
  });

  // Plan 91, 1.8-226.
  it.each<AppErrorCode>(['upstream_unavailable', 'timeout', 'rate_limited'])(
    'says the service is down, not that nobody is signed in, on %s',
    async (code) => {
      serverFetch.mockRejectedValue(new AppError(code, 'down'));

      await expect(getCurrentUser()).rejects.toMatchObject({
        code: 'upstream_unavailable',
        digest: SERVICE_UNAVAILABLE_DIGEST,
      });
      expect(await getCurrentUserOrGuest()).toBeNull();
      expect(await viewerOrOutage()).toMatchObject({ status: 502 });
    },
  );

  it('says the same when the session could not be renewed', async () => {
    readAccessToken.mockResolvedValue(undefined);
    attemptRefresh.mockResolvedValue('unavailable');

    await expect(getCurrentUser()).rejects.toMatchObject({ digest: SERVICE_UNAVAILABLE_DIGEST });
    expect(await getCurrentUserOrGuest()).toBeNull();
  });

  it('shows an open page to a signed-in visitor as their own', async () => {
    expect(await getCurrentUserOrGuest()).toMatchObject({ userId: 'user-1' });
  });
});
