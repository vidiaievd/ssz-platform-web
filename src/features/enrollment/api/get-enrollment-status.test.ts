import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api/server-fetcher', () => ({ serverFetch: vi.fn() }));

import { serverFetch } from '@/lib/api/server-fetcher';
import { getEnrollmentStatus } from './get-enrollment-status';

beforeEach(() => {
  vi.mocked(serverFetch).mockReset();
});

describe('getEnrollmentStatus', () => {
  // Plan 91, finding 1.8-7: `schoolId: null` failed the parse and every self-study learner had none.
  it('reads a self-study enrolment, whose school is null', async () => {
    vi.mocked(serverFetch).mockResolvedValue([
      { id: 'e1', containerId: 'course-1', schoolId: null, status: 'ACTIVE' },
      { id: 'e2', containerId: 'course-2', schoolId: 'school-1', status: 'COMPLETED' },
    ]);

    await expect(getEnrollmentStatus()).resolves.toEqual(['course-1']);
  });
});
