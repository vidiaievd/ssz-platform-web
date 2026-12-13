import 'server-only';

import { serverFetch } from '@/lib/api/server-fetcher';

import { CourseCardGrid, type MarketingCourse } from './course-card-grid';

/** How long the site waits for the catalogue before it draws the page without the block. */
const CATALOGUE_TIMEOUT_MS = 3000;

/**
 * Public courses read on the server — the same query as `/catalogue` (published public courses,
 * obsolete ones left out by the content service). The catalogue failing, slow or empty hides the
 * block and leaves the page whole (spec 20 §3.4, §6 «Состояния»).
 *
 * The visitor's token goes along when there is one. Without it the content service still answers
 * 401 to a list of containers (plan 91, finding 1.8-156), so a visitor who is not signed in sees no
 * block until that is fixed.
 */
export async function CourseCards({ limit = 3 }: { limit?: number }) {
  const courses = await readPublicCourses(limit);
  if (courses.length === 0) return null;
  return <CourseCardGrid courses={courses} />;
}

async function readPublicCourses(limit: number): Promise<MarketingCourse[]> {
  try {
    const page = await serverFetch<{ items: MarketingCourse[] }>({
      service: 'content',
      path: '/containers',
      query: { visibility: 'public', containerType: 'course', limit, page: 1 },
      timeoutMs: CATALOGUE_TIMEOUT_MS,
      expectedErrorStatuses: [401],
    });
    return page.items.slice(0, limit);
  } catch {
    return [];
  }
}
