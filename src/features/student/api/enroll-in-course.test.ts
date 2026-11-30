import { afterEach, describe, expect, it, vi } from 'vitest';

import { enrollInCourse } from './enroll-in-course';

function answer(status: number, body: unknown = {}) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

// Plan 91, finding 1.8-7: «Start the course» showed a toast and enrolled nobody.
describe('enrollInCourse', () => {
  it('posts the course to the enrolment BFF', async () => {
    const fetchMock = answer(201, { id: 'e1' });

    await expect(enrollInCourse('course-1')).resolves.toBe('enrolled');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/enrollment',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ containerId: 'course-1' }) }),
    );
  });

  it('takes a repeat as a course to continue', async () => {
    answer(409, { error: 'Already enrolled' });
    await expect(enrollInCourse('course-1')).resolves.toBe('already');
  });

  it('refuses an obsolete course', async () => {
    answer(409, { error: 'COURSE_OBSOLETE', code: 'COURSE_OBSOLETE' });
    await expect(enrollInCourse('course-1')).resolves.toBe('failed');
  });

  it('fails on a server error or a broken network', async () => {
    answer(500);
    await expect(enrollInCourse('course-1')).resolves.toBe('failed');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await expect(enrollInCourse('course-1')).resolves.toBe('failed');
  });
});
