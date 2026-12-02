'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';

import { useCan, type Entitlements } from '@/features/entitlements';
import { schoolLearnerOf } from '@/features/student/exercises/api/use-school-learner';
import type { AiPrecheckSettings } from '@/features/school/types/ai-precheck';

/** The feature key a school's plan needs before its learners rehearse with a model. */
const FEATURE = 'ai.practice' as const;

interface EnrollmentRow {
  containerId?: string;
  schoolId?: string | null;
  status?: string;
}

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  return (await res.json()) as T | null;
}

/**
 * The school the learner reads this course through; none for a self-study course. Outside a
 * course: `'unknown'` when any active enrolment goes through a school (which one would pay is not
 * known), else none — the same rule as `schoolLearnerOf` (plan 91, 1.8-16 / 1.8-24).
 */
async function schoolOf(courseId: string | null): Promise<string | null | 'unknown'> {
  const rows = await getJson<EnrollmentRow[]>('/api/enrollment');
  if (courseId === null) return schoolLearnerOf(rows, null) ? 'unknown' : null;
  if (!Array.isArray(rows)) return null;
  const row = rows.find(
    (r) =>
      r.containerId === courseId &&
      typeof r.schoolId === 'string' &&
      r.schoolId !== '' &&
      (r.status ?? '').toUpperCase() === 'ACTIVE',
  );
  return row?.schoolId ?? null;
}

/**
 * Whether «Check» with a model is drawn for the exercises of the course on screen (platform
 * plan 84, web step 8; plan 91, step 1a.4 for a learner without a school).
 *
 * At a school the school pays: it has to have switched the rehearsal on
 * (`GET schools/:id/ai-precheck`) and have `ai.practice` in its plan. Without a school the
 * learner's own plan pays (plan 91, step 1a.2) — `ai.practice` in the rights the student shell
 * read for them. Which school is the learner's enrolment in the course — read from the route,
 * since the solvers know only their exercise. A page outside a course (a redo from «My work»)
 * draws the button only for a learner with no school at all: their own plan pays wherever the
 * work is (plan 91, 1.8-24); with a school somewhere the payer is not known, so nothing is
 * drawn. This only hides a button: the engine checks the same things
 * and refuses with 403 (or answers `refused`), so a wrong guess here lets nothing in.
 */
export function usePrecheckAvailability(): boolean {
  const params = useParams<{ courseId?: string }>();
  const courseId = typeof params?.courseId === 'string' ? params.courseId : null;
  const ownPlan = useCan()(FEATURE);

  const { data } = useQuery<boolean | 'own'>({
    queryKey: ['precheck-availability', courseId],
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const schoolId = await schoolOf(courseId);
      if (schoolId === 'unknown') return false;
      if (schoolId === null) return 'own';
      const [setting, rights] = await Promise.all([
        getJson<AiPrecheckSettings>(`/api/schools/${schoolId}/ai-precheck`),
        getJson<Entitlements>(`/api/subscriptions/me?workspaceId=${schoolId}`),
      ]);
      return setting?.enabled === true && rights?.features[FEATURE]?.enabled === true;
    },
  });
  return data === 'own' ? ownPlan : data === true;
}
