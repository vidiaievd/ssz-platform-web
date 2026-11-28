'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';

interface EnrollmentRow {
  containerId?: string;
  schoolId?: string | null;
  status?: string;
}

/**
 * Whether the learner reads this course through a school, from their enrolments (OPEN-QUESTIONS
 * П-9, the phone's `useSchoolLearner`). Only an active enrolment in the course without a school
 * says «no»: anything unknown — no course in the route, rows not read yet, no such enrolment — is
 * a school's, so a learner never loses the words that their work goes to a teacher.
 */
export function schoolLearnerOf(rows: unknown, courseId: string | null): boolean {
  if (courseId === null || !Array.isArray(rows)) return true;
  const row = (rows as EnrollmentRow[]).find(
    (r) => r.containerId === courseId && (r.status ?? '').toUpperCase() === 'ACTIVE',
  );
  if (row === undefined) return true;
  return typeof row.schoolId === 'string' && row.schoolId !== '';
}

/**
 * At a school the work is handed in to be read («Hand in for review»); on one's own it is only
 * finished («Done»), and no teacher listens. Read from the route's course, as the solvers know
 * only their exercise; a page outside a course keeps the school's words.
 */
export function useSchoolLearner(): boolean {
  const params = useParams<{ courseId?: string }>();
  const courseId = typeof params?.courseId === 'string' ? params.courseId : null;

  const { data } = useQuery<unknown>({
    queryKey: ['enrollment-rows'],
    enabled: courseId !== null,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res = await fetch('/api/enrollment');
      return res.ok ? ((await res.json()) as unknown) : null;
    },
  });
  return schoolLearnerOf(data, courseId);
}
