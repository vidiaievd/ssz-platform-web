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

const { verifyEmailConfirmAction, verifyEmailCodeAction, resendVerificationAction } = await import('./verify-email');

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

const CODE = 'http://auth.test/api/v1/auth/email/verify/code';
const RESEND = 'http://auth.test/api/v1/auth/email/verify/resend';

// Plan 97, step 11: the six-digit code opens the session on the same screen.
describe('verifyEmailCodeAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookieGet.mockImplementation((name: string) =>
      name === 'ssz_pending_verify' ? { value: 'olena@example.test' } : undefined,
    );
  });

  it('confirms the address the registration left behind and opens a web session', async () => {
    let body: unknown;
    server.use(
      http.post(CODE, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ accessToken: 'a', refreshToken: 'r', accessTokenExpiresAt: '', refreshTokenExpiresAt: '' });
      }),
      http.get('http://auth.test/api/v1/auth/me', () => HttpResponse.json({ roles: ['student'] })),
    );

    const result = await verifyEmailCodeAction({ code: '123456' });

    expect(body).toEqual({ email: 'olena@example.test', code: '123456', clientType: 'web' });
    expect(result).toEqual({ ok: true, value: { kind: 'session', roles: ['student'] } });
    expect(mockCookieSet).toHaveBeenCalledWith('ssz_at', 'a', expect.any(Object));
    expect(mockCookieDelete).toHaveBeenCalledWith('ssz_pending_verify');
  });

  it('a typed address wins over the cookie', async () => {
    let body: { email?: string } = {};
    server.use(
      http.post(CODE, async ({ request }) => {
        body = (await request.json()) as { email?: string };
        return HttpResponse.json({ code: 'VERIFICATION_CODE_EXPIRED' }, { status: 400 });
      }),
    );

    await verifyEmailCodeAction({ code: '123456', email: 'other@example.test' });

    expect(body.email).toBe('other@example.test');
  });

  it('a wrong code keeps the tries it has left, no session', async () => {
    server.use(
      http.post(CODE, () =>
        HttpResponse.json({ code: 'VERIFICATION_CODE_INVALID', attemptsLeft: 3 }, { status: 400 }),
      ),
    );

    const result = await verifyEmailCodeAction({ code: '000000' });

    expect(result).toEqual({ ok: true, value: { kind: 'invalid', attemptsLeft: 3 } });
    expect(mockCookieSet).not.toHaveBeenCalled();
  });

  it.each([
    ['VERIFICATION_CODE_EXPIRED', 400, 'expired'],
    ['VERIFICATION_CODE_UNAVAILABLE', 503, 'unavailable'],
  ])('%s → %s', async (code, status, kind) => {
    server.use(http.post(CODE, () => HttpResponse.json({ code }, { status })));

    const result = await verifyEmailCodeAction({ code: '123456' });

    expect(result).toEqual({ ok: true, value: { kind } });
  });

  it('a confirmed address or 2FA sends to sign in', async () => {
    server.use(http.post(CODE, () => HttpResponse.json({ code: 'SIGN_IN_REQUIRED' }, { status: 409 })));

    const result = await verifyEmailCodeAction({ code: '123456' });

    expect(result).toEqual({ ok: true, value: { kind: 'sign_in_required' } });
  });

  it('a blocked account is an error the screen names', async () => {
    server.use(http.post(CODE, () => HttpResponse.json({ code: 'ACCOUNT_BLOCKED' }, { status: 403 })));

    const result = await verifyEmailCodeAction({ code: '123456' });

    expect(result.ok).toBe(false);
  });

  it('refuses anything but six digits without asking auth', async () => {
    const result = await verifyEmailCodeAction({ code: '12a456' });
    expect(result.ok).toBe(false);
  });
});

describe('resendVerificationAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks the public resend for the remembered address — no session needed', async () => {
    mockCookieGet.mockImplementation((name: string) =>
      name === 'ssz_pending_verify' ? { value: 'olena@example.test' } : undefined,
    );
    let body: unknown;
    let auth: string | null = 'unset';
    server.use(
      http.post(RESEND, async ({ request }) => {
        body = await request.json();
        auth = request.headers.get('authorization');
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const result = await resendVerificationAction();

    expect(result.ok).toBe(true);
    expect(body).toEqual({ email: 'olena@example.test' });
    expect(auth).toBeNull();
  });

  it('without any address it does not call auth', async () => {
    mockCookieGet.mockImplementation(() => undefined);
    const result = await resendVerificationAction();
    expect(result.ok).toBe(false);
  });
});
