// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }),
  headers: async () => new Headers(),
}));

vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));

const { GET, POST } = await import('./route');
const { GET: DOWNLOAD } = await import('./[id]/download/route');
const { GET: FILE } = await import('./[id]/files/[assetId]/route');
import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors/app-error';

const EXPORT_ID = '0b9a5d3e-2f43-4f7e-9d8c-1a2b3c4d5e6f';
const ASSET_ID = '7f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f';

beforeEach(() => {
  vi.mocked(serverFetch).mockReset();
});

// Plan 96, step 19: «Download my data» through the BFF.
describe('/api/security/data-export', () => {
  it('reads my latest request from operations-service', async () => {
    vi.mocked(serverFetch).mockResolvedValueOnce({ latest: null, nextAllowedAt: null });

    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ latest: null, nextAllowedAt: null });
    expect(vi.mocked(serverFetch).mock.calls[0]![0]).toMatchObject({ service: 'operations', path: '/me/data-export' });
  });

  it('opens a request and answers 202', async () => {
    vi.mocked(serverFetch).mockResolvedValueOnce({ id: EXPORT_ID, status: 'pending' });

    const res = await POST();

    expect(res.status).toBe(202);
    expect(vi.mocked(serverFetch).mock.calls[0]![0]).toMatchObject({ method: 'POST', path: '/me/data-export' });
  });

  it('passes the 30-day refusal on with the date of the next request', async () => {
    vi.mocked(serverFetch).mockRejectedValueOnce(
      new AppError('rate_limited', 'Upstream 429', {
        code: 'EXPORT_RATE_LIMITED',
        nextAllowedAt: '2027-01-01T10:00:00.000Z',
      }),
    );

    const res = await POST();

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ code: 'EXPORT_RATE_LIMITED', nextAllowedAt: '2027-01-01T10:00:00.000Z' });
  });

  it('answers 401 when signed out and 502 when the service is down', async () => {
    vi.mocked(serverFetch).mockRejectedValueOnce(new AppError('unauthenticated', 'no token'));
    expect((await GET()).status).toBe(401);

    vi.mocked(serverFetch).mockRejectedValueOnce(new AppError('upstream_unavailable', 'down'));
    expect((await POST()).status).toBe(502);
  });
});

describe('archive and file links', () => {
  const request = new Request('http://web.test/api/security/data-export/x/download');
  const params = { params: Promise.resolve({ id: EXPORT_ID, assetId: ASSET_ID }) };

  it('redirects the archive link to a freshly signed storage URL', async () => {
    vi.mocked(serverFetch).mockResolvedValueOnce({ url: 'https://s3.test/archive.zip?sig=1', expiresAt: 'x' });

    const res = await DOWNLOAD(request, params);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://s3.test/archive.zip?sig=1');
    expect(vi.mocked(serverFetch).mock.calls[0]![0]).toMatchObject({
      service: 'operations',
      path: `/me/data-export/${EXPORT_ID}/download`,
    });
  });

  it('redirects a file link of files.json the same way', async () => {
    vi.mocked(serverFetch).mockResolvedValueOnce({ url: 'https://s3.test/take.wav?sig=1', expiresAt: 'x' });

    const res = await FILE(request, params);

    expect(res.headers.get('location')).toBe('https://s3.test/take.wav?sig=1');
    expect(vi.mocked(serverFetch).mock.calls[0]![0]).toMatchObject({
      path: `/me/data-export/${EXPORT_ID}/files/${ASSET_ID}`,
    });
  });

  it('sends a signed-out visitor to sign in and back to the security screen', async () => {
    vi.mocked(serverFetch).mockRejectedValueOnce(new AppError('unauthenticated', 'no token'));

    const res = await FILE(request, params);

    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('redirect')).toBe('/account/security');
  });

  it.each([
    [new AppError('gone', 'Upstream 410', { statusCode: 410, message: 'EXPORT_EXPIRED' }), 'expired'],
    [new AppError('gone', 'Upstream 410', { statusCode: 410, message: 'FILE_GONE' }), 'file_gone'],
    [new AppError('conflict', 'Upstream 409', { message: 'EXPORT_NOT_READY' }), 'not_ready'],
    [new AppError('not_found', 'Upstream 404', { message: 'EXPORT_NOT_FOUND' }), 'not_found'],
    [new AppError('validation', 'Upstream 400', null), 'not_found'],
    [new AppError('upstream_unavailable', 'Upstream 503', null), 'unavailable'],
    [new Error('socket hang up'), 'unavailable'],
  ])('a link that cannot open lands on the security screen saying why (%#)', async (error, problem) => {
    vi.mocked(serverFetch).mockRejectedValueOnce(error);

    const res = await FILE(request, params);

    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/account/security');
    expect(location.searchParams.get('dataExport')).toBe(problem);
  });
});
