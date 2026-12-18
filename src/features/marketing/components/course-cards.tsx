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
 * The visitor's token goes along when there is one. Without it the content service answers the
 * public catalogue only — public, published, neither obsolete nor archived (plan 91, 1.8-156).
 * A stale token is still a 401, which hides the block like any other refusal.
 */
export async function CourseCards({ limit = 3 }: { limit?: number }) {
  const courses = await readPublicCourses(limit);
  if (courses.length === 0) return null;
  return <CourseCardGrid courses={courses} />;
}

/**
 * The same read for a page that draws the block itself (the home page drops the whole band, heading
 * included, when this comes back empty).
 */
export async function readPublicCourses(limit: number): Promise<MarketingCourse[]> {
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
