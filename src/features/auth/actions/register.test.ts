// @vitest-environment node

import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw/server';
import { PRIVACY_VERSION, TERMS_VERSION } from '@/lib/legal/versions';

const mockCookieSet = vi.fn();

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: vi.fn(), set: mockCookieSet, delete: vi.fn() }),
  headers: async () => new Headers(),
}));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }));

const { registerAction } = await import('./register');

const REGISTER = 'http://auth.test/api/v1/auth/register';
const input = {
  email: 'olena@example.test',
  password: '!Password1234',
  acceptedTerms: true as const,
  ageConfirmed: true as const,
};

// Plan 97, step 10: auth refuses a registration without consent, age and (for letters) language.
describe('registerAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends the consent versions, the age confirmation and the page language', async () => {
    let body: unknown;
    server.use(
      http.post(REGISTER, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ userId: 'u-1', email: input.email }, { status: 201 });
      }),
    );

    const result = await registerAction({ ...input, role: 'student' });

    expect(result).toEqual({ ok: true, value: { userId: 'u-1', email: input.email } });
    expect(body).toEqual({
      email: input.email,
      password: input.password,
      role: 'student',
      locale: 'ru',
      clientType: 'web',
      consent: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION },
      ageConfirmed: true,
    });
    // The code screen reads the address from here — not from the URL.
    expect(mockCookieSet).toHaveBeenCalledWith('ssz_pending_verify', input.email, expect.any(Object));
  });

  it('a learner is the default role', async () => {
    let role: unknown;
    server.use(
      http.post(REGISTER, async ({ request }) => {
        role = ((await request.json()) as { role: unknown }).role;
        return HttpResponse.json({ userId: 'u-1', email: input.email }, { status: 201 });
      }),
    );

    await registerAction(input);

    expect(role).toBe('student');
  });

  it('keeps the invitation for after the confirmation', async () => {
    server.use(http.post(REGISTER, () => HttpResponse.json({ userId: 'u', email: input.email }, { status: 201 })));

    await registerAction({ ...input, inviteToken: 'inv-1' });

    expect(mockCookieSet).toHaveBeenCalledWith('ssz_pending_invite', 'inv-1', expect.any(Object));
  });

  it('never sends a registration without the age confirmation', async () => {
    const result = await registerAction({ ...input, ageConfirmed: false as unknown as true });
    expect(result.ok).toBe(false);
  });
});
