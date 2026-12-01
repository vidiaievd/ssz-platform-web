// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';

const mockCookieDelete = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: vi.fn(() => ({ value: 'access' })), set: vi.fn(), delete: mockCookieDelete }),
  headers: async () => new Headers(),
}));

const { deleteAccountAction } = await import('./delete-account');

const ME = 'http://auth.test/api/v1/auth/me';

// Plan 91, 1.8-54: the web asks for deletion the way the phone does.
describe('deleteAccountAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends the password, ends this browser session and answers the purge date', async () => {
    let body: unknown;
    server.use(
      http.delete(ME, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { deletionRequestedAt: '2026-12-01T12:00:00Z', purgeAfter: '2026-12-31T12:00:00Z' },
          { status: 202 },
        );
      }),
    );

    await expect(deleteAccountAction('secret')).resolves.toEqual({ ok: true, purgeAfter: '2026-12-31T12:00:00Z' });
    expect(body).toEqual({ password: 'secret' });
    expect(mockCookieDelete).toHaveBeenCalled();
  });

  it.each([
    [403, 'INVALID_PASSWORD', 'wrong_password'],
    [409, 'CONTACT_SUPPORT', 'contact_support'],
    [423, 'ACCOUNT_LOCKED', 'locked'],
  ])('%i %s → %s, the session stays', async (status, code, refusal) => {
    server.use(http.delete(ME, () => HttpResponse.json({ code, status }, { status })));

    await expect(deleteAccountAction('secret')).resolves.toEqual({ ok: false, refusal });
    expect(mockCookieDelete).not.toHaveBeenCalled();
  });

  it('anything else is a plain failure', async () => {
    server.use(http.delete(ME, () => HttpResponse.json({}, { status: 500 })));

    await expect(deleteAccountAction('secret')).resolves.toEqual({ ok: false, refusal: 'failed' });
  });
});
