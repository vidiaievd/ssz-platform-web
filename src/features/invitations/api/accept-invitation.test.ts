// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors/app-error';

const serverFetchMock = vi.fn();
vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: serverFetchMock }));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

const { acceptInvitation } = await import('./mutations');

beforeEach(() => {
  serverFetchMock.mockReset();
});

// Plan 91, 1.8-50: a tutor's invitation is a school invitation of their workspace; the
// pre-workspace tutoring accept route is gone, so nothing is asked a second time.
describe('acceptInvitation', () => {
  it('accepts through the school route only', async () => {
    serverFetchMock.mockResolvedValue({ seats: null });

    await expect(acceptInvitation('tok-1')).resolves.toEqual({ ok: true, alreadyMember: false });
    expect(serverFetchMock).toHaveBeenCalledTimes(1);
    expect(serverFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/schools/invitations/tok-1/accept', method: 'POST' }),
    );
  });

  it('an unknown token is terminal, without a second try elsewhere', async () => {
    serverFetchMock.mockRejectedValue(new AppError('not_found', 'Invitation not found'));

    await expect(acceptInvitation('tok-1')).resolves.toEqual({ ok: false, reason: 'terminal' });
    expect(serverFetchMock).toHaveBeenCalledTimes(1);
  });
});
