import 'server-only';

import { z } from 'zod';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';

const EnrollmentItem = z.object({
  id: z.string(),
  // A self-study enrolment answers `schoolId: null` (plan 91, finding 1.8-7).
  containerId: z.string().nullish(),
  schoolId: z.string().nullish(),
  status: z.string(),
});

const EnrollmentList = z.array(EnrollmentItem);

/**
 * Returns active enrollment IDs for the current user.
 * Used by the enrolled-section layout to gate access.
 */
export async function getEnrollmentStatus(): Promise<string[]> {
  try {
    const raw = await serverFetch({
      service: 'enrollment',
      path: '/enrollments',
    });

    const parsed = EnrollmentList.safeParse(raw);
    if (!parsed.success) return [];

    return parsed.data
      .filter((e) => e.status.toUpperCase() === 'ACTIVE')
      .map((e) => e.containerId ?? e.schoolId ?? e.id);
  } catch (e) {
    if (e instanceof AppError && e.code === 'unauthenticated') return [];
    return [];
  }
}
