// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';

const mockCookieGet = vi.fn((_: string) => undefined as { value: string } | undefined);
const mockCookieSet = vi.fn();
const mockCookieDelete = vi.fn();

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: mockCookieGet, set: mockCookieSet, delete: mockCookieDelete }),
  headers: async () => new Headers(),
}));

const { verifyEmailConfirmAction } = await import('./verify-email');

const CONFIRM = 'http://auth.test/api/v1/auth/email/verify/confirm';

describe('verifyEmailConfirmAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('signs the user in the first time the link confirms the address', async () => {
    server.use(
      http.post(CONFIRM, () =>
        HttpResponse.json({ accessToken: 'a', refreshToken: 'r', accessTokenExpiresAt: '', refreshTokenExpiresAt: '' }),
      ),
      http.get('http://auth.test/api/v1/auth/me', () => HttpResponse.json({ roles: ['student'] })),
    );

    const result = await verifyEmailConfirmAction('link');

    expect(result).toEqual({ ok: true, value: { roles: ['student'] } });
    expect(mockCookieSet).toHaveBeenCalled();
  });

  // Plan 91, 1.8-6: the link is not a password — opened again, or behind 2FA, it sends to sign in.
  it.each(['EMAIL_ALREADY_VERIFIED', 'SIGN_IN_REQUIRED'])('409 %s → sign in, no session', async (code) => {
    server.use(
      http.post(CONFIRM, () => HttpResponse.json({ code, status: 409, title: 'refused' }, { status: 409 })),
    );

    const result = await verifyEmailConfirmAction('link');

    expect(result).toEqual({ ok: true, value: { signInRequired: true } });
    expect(mockCookieSet).not.toHaveBeenCalled();
  });

  it('an expired link is still an error', async () => {
    server.use(http.post(CONFIRM, () => HttpResponse.json({ code: 'INVALID_TOKEN' }, { status: 401 })));

    const result = await verifyEmailConfirmAction('link');

    expect(result.ok).toBe(false);
  });
});
