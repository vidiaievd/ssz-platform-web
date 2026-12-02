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
 * says «no»: anything unknown — rows not read yet, no such enrolment — is a school's, so a learner
 * never loses the words that their work goes to a teacher.
 *
 * Outside a course (a redo from «My work») the course is not known, so the learner's enrolments
 * as a whole decide: someone with no active enrolment through a school has no teacher anywhere,
 * and «every piece of work is read by a teacher» was simply untrue for them (plan 91, 1.8-16).
 */
export function schoolLearnerOf(rows: unknown, courseId: string | null): boolean {
  if (!Array.isArray(rows)) return true;
  const active = (rows as EnrollmentRow[]).filter(
    (r) => (r.status ?? '').toUpperCase() === 'ACTIVE',
  );
  const viaSchool = (r: EnrollmentRow) => typeof r.schoolId === 'string' && r.schoolId !== '';
  if (courseId === null) return active.length === 0 || active.some(viaSchool);
  const row = active.find((r) => r.containerId === courseId);
  if (row === undefined) return true;
  return viaSchool(row);
}

/**
 * At a school the work is handed in to be read («Hand in for review»); on one's own it is only
 * finished («Done»), and no teacher listens. Read from the route's course, as the solvers know
 * only their exercise; outside a course, see `schoolLearnerOf`.
 */
export function useSchoolLearner(): boolean {
  const params = useParams<{ courseId?: string }>();
  const courseId = typeof params?.courseId === 'string' ? params.courseId : null;

  const { data } = useQuery<unknown>({
    queryKey: ['enrollment-rows'],
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res = await fetch('/api/enrollment');
      return res.ok ? ((await res.json()) as unknown) : null;
    },
  });
  return schoolLearnerOf(data, courseId);
}
