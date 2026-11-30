import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EntitlementsProvider, type Entitlements } from '@/features/entitlements';

import { usePrecheckAvailability } from './use-precheck-availability';

const route = vi.hoisted(() => ({ params: { courseId: 'course-1' } as { courseId?: string } }));
vi.mock('next/navigation', () => ({ useParams: () => route.params }));

const own = (practice: boolean): Entitlements => ({
  account: { type: 'user', externalId: 'u1' },
  subscription: null,
  features: practice ? { 'ai.practice': { enabled: true, monthlyCredits: '150', limits: {} } } : {},
  validUntil: '2099-01-01T00:00:00.000Z',
  version: 1,
});

function wrapper(entitlements: Entitlements) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <EntitlementsProvider entitlements={entitlements}>{children}</EntitlementsProvider>
      </QueryClientProvider>
    );
  }
  return Wrapper;
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

afterEach(() => {
  vi.unstubAllGlobals();
  route.params = { courseId: 'course-1' };
});

describe('«Check» for a learner without a school (plan 91, 1a.4)', () => {
  it('is drawn when the learner’s own plan has ai.practice', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      json([{ containerId: 'course-1', schoolId: null, status: 'ACTIVE' }]),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => usePrecheckAvailability(), { wrapper: wrapper(own(true)) });

    await waitFor(() => expect(result.current).toBe(true));
    // No school, so nothing is asked about one.
    expect(fetchMock.mock.calls.map(([u]) => String(u))).toEqual(['/api/enrollment']);
  });

  it('is not drawn when the own plan has no ai.practice', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      json([{ containerId: 'course-1', schoolId: null, status: 'ACTIVE' }]),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => usePrecheckAvailability(), {
      wrapper: wrapper(own(false)),
    });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('at a school it is the school’s setting and plan, not the learner’s', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/enrollment') {
        return json([{ containerId: 'course-1', schoolId: 's1', status: 'ACTIVE' }]);
      }
      if (url.endsWith('/ai-precheck')) return json({ enabled: false });
      return json({ features: { 'ai.practice': { enabled: true } } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => usePrecheckAvailability(), { wrapper: wrapper(own(true)) });

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/ai-precheck'))).toBe(true),
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current).toBe(false);
  });
});

// Plan 91, 1.8-24: a redo from «My work» has no course in the route, and the button was never
// drawn — also for a learner whose own plan pays wherever the work is.
describe('«Check» outside a course', () => {
  it('is drawn for a learner with no school anywhere, on their own plan', async () => {
    route.params = {};
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json([{ containerId: 'course-1', schoolId: null, status: 'ACTIVE' }])),
    );
    const { result } = renderHook(() => usePrecheckAvailability(), { wrapper: wrapper(own(true)) });
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('is not drawn when any active enrolment goes through a school — the payer is not known', async () => {
    route.params = {};
    const fetchMock = vi.fn(async () =>
      json([
        { containerId: 'course-1', schoolId: null, status: 'ACTIVE' },
        { containerId: 'course-2', schoolId: 's1', status: 'ACTIVE' },
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => usePrecheckAvailability(), { wrapper: wrapper(own(true)) });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current).toBe(false);
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it('is not drawn when the enrolments cannot be read', async () => {
    route.params = {};
    const fetchMock = vi.fn(async () => new Response('', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => usePrecheckAvailability(), { wrapper: wrapper(own(true)) });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current).toBe(false);
  });
});
