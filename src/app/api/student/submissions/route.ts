import { type NextRequest, NextResponse } from 'next/server';

import { viewerOrOutage } from '@/features/auth/api/viewer-or-outage';
import { serverFetch } from '@/lib/api/server-fetcher';
import { fetchProfileSummaries } from '@/lib/api/profile-directory';
import { env } from '@/lib/env';
import { buildSlaMap } from '@/features/review/lib/sla-map';
import type { ProvisionalVerdict } from '@/features/student/exercises/types/attempts';
import type {
  MySubmission,
  MySubmissionAdvisory,
  MySubmissionsFilter,
  MySubmissionSelfRating,
  MySubmissionsResponse,
  MySubmissionStatus,
} from '@/features/student/submissions/types';

/** The engine's answer to `GET /internal/attempts/review/mine` (plan 47.1). */
interface EngineSubmission {
  attemptId: string;
  exerciseId: string;
  templateCode: string;
  targetLanguage: string;
  exercisePath: { course?: string | null; module?: string | null; exercise?: string | null } | null;
  containerId: string | null;
  schoolId: string | null;
  submittedAt: string;
  status: MySubmissionStatus;
  attemptNo: number;
  decision: {
    verdict: 'approved' | 'returned';
    /** Absent from an engine before plan 79, 2.3a — every verdict there was a teacher's. */
    by?: 'teacher' | 'ai';
    /** `null` for a model's verdict. */
    byUserId: string | null;
    at: string;
    comment: string | null;
  } | null;
  /** Plan 80: a model's verdict on pending school work; absent from older engines. */
  provisional?: ProvisionalVerdict | null;
  /** OQ-110: the model reads this work first; absent from older engines. */
  aiFirst?: boolean;
  canResubmit: boolean;
  /** Plan 96, П-15: the learner's own rating of a `self` row; absent from older engines. */
  selfRating?: MySubmissionSelfRating | null;
  /** Plan 91, 1.8-91: a model's advisory suggestion on a `self` row; absent from older engines. */
  advisory?: { status?: unknown; suggestedRating?: unknown } | null;
}

interface EngineList {
  items: EngineSubmission[];
  nextCursor: string | null;
}

const FILTERS: readonly MySubmissionsFilter[] = ['all', 'pending', 'returned', 'approved', 'self'];
const SELF_RATINGS: readonly MySubmissionSelfRating[] = ['GOOD', 'HARD', 'AGAIN'];

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

const HOUR_MS = 60 * 60 * 1000;

/**
 * Everything one learner has handed in to a person (or, without a school, to a model or to
 * their own rating — `self`, plan 96 П-15), and what became of it.
 *
 * Three services answer three parts of one screen, and the split is the same as the
 * teacher's queue beside it. The engine holds what happened and authorises nothing — so
 * the learner id it is handed is the session's, never the caller's to name. The promise
 * comes from the school and its courses, because a response time is a thing a school said
 * and not a thing the engine knows (plan 44 §0.1). The teacher's name comes last, from the
 * directory, and its absence costs a name rather than the screen.
 *
 * What a learner must never see is absent by construction rather than by trimming: the
 * engine route this reads does not carry the answer key, the validator's breakdown, or
 * per-item notes, so there is nothing here to filter out and nothing for the next field
 * added upstream to slip through (invariant 1).
 */
export async function GET(request: NextRequest) {
  const user = await viewerOrOutage();
  if (user instanceof NextResponse) return user;
  // A session without a subject is not a learner this list could be about — and the
  // engine takes the id as given, so guessing one here would be handing it someone
  // else's work.
  if (!user?.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.userId;

  const { searchParams } = request.nextUrl;
  const requested = searchParams.get('status');
  const status: MySubmissionsFilter = FILTERS.includes(requested as MySubmissionsFilter)
    ? (requested as MySubmissionsFilter)
    : 'all';
  const limit = Math.min(Number(searchParams.get('limit')) || DEFAULT_LIMIT, MAX_LIMIT);
  const cursor = searchParams.get('cursor');

  let list: EngineList;
  try {
    list = await serverFetch<EngineList>({
      service: 'exercises',
      path: '/internal/attempts/review/mine',
      directBaseUrl: env.EXERCISE_SERVICE_INTERNAL_URL,
      headers: { 'x-internal-token': env.INTERNAL_SERVICE_TOKEN ?? '' },
      anonymous: true,
      query: {
        userId,
        status,
        limit,
        ...(cursor ? { cursor } : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load your submissions' }, { status: 502 });
  }

  const [promises, people] = await Promise.all([
    resolvePromises(list.items),
    fetchProfileSummaries(list.items.map((item) => item.decision?.byUserId ?? '')),
  ]);

  const items: MySubmission[] = list.items.map((item) => ({
    id: item.attemptId,
    exerciseId: item.exerciseId,
    exerciseType: item.templateCode,
    targetLanguage: item.targetLanguage,
    exerciseTitle: item.exercisePath?.exercise ?? null,
    course: item.exercisePath?.course ?? null,
    // The engine's snapshot calls it `module`, which is the shape of the catalogue; the
    // learner's word for the same thing is the one on their sidebar.
    lesson: item.exercisePath?.module ?? null,
    containerId: item.containerId,
    submittedAt: item.submittedAt,
    status: item.status,
    attemptNo: item.attemptNo,
    expectedResponseBy: expectedResponseBy(item, promises),
    decision: item.decision
      ? {
          verdict: item.decision.verdict,
          by: item.decision.by ?? 'teacher',
          teacherId: item.decision.byUserId,
          // A model's verdict has nobody to name; the row labels it as AI instead.
          teacherName:
            item.decision.byUserId === null
              ? null
              : (people[item.decision.byUserId]?.displayName ?? null),
          at: item.decision.at,
          comment: item.decision.comment,
        }
      : null,
    // Only a learner with no school is read by a model, and only one with a verdict on
    // record can say who read it; a waiting row without a school is waiting for the model.
    reader: item.decision?.by ?? (item.schoolId === null ? 'ai' : 'teacher'),
    // Copied field by field: the engine's verdict carries nothing else for the learner.
    provisional:
      item.status === 'pending' && item.provisional
        ? {
            outcome: item.provisional.outcome,
            comment: item.provisional.comment,
            at: item.provisional.at,
            countsAt: item.provisional.countsAt,
          }
        : null,
    aiFirst: item.status === 'pending' && item.aiFirst === true,
    canResubmit: item.canResubmit,
    selfRating:
      item.status === 'self' && SELF_RATINGS.includes(item.selfRating as MySubmissionSelfRating)
        ? (item.selfRating as MySubmissionSelfRating)
        : null,
    advisory: item.status === 'self' ? advisoryOf(item.advisory) : null,
  }));

  const body: MySubmissionsResponse = {
    summary:
      status === 'all'
        ? {
            pending: items.filter((item) => item.status === 'pending').length,
            // Only work still to redo: a return a later hand-in superseded is history
            // (`canResubmit: false`, plan 91, 1.8-141).
            returned: items.filter((item) => item.status === 'returned' && item.canResubmit).length,
            partial: list.nextCursor !== null,
          }
        : null,
    items,
    nextCursor: list.nextCursor,
  };

  return NextResponse.json(body);
}

const ADVISORY_STATUSES: readonly MySubmissionAdvisory['status'][] = [
  'pending',
  'ready',
  'unavailable',
];

/** The row's advisory suggestion, copied field by field; a suggestion only when ready. */
function advisoryOf(raw: EngineSubmission['advisory']): MySubmissionAdvisory | null {
  if (raw === null || raw === undefined) return null;
  const status = raw.status as MySubmissionAdvisory['status'];
  if (!ADVISORY_STATUSES.includes(status)) return null;
  const rating = raw.suggestedRating as MySubmissionSelfRating;
  return {
    status,
    suggestedRating: status === 'ready' && SELF_RATINGS.includes(rating) ? rating : null,
  };
}

/**
 * The response time each school promised, for the courses on this page.
 *
 * One learner's list crosses schools — a private tutor and a language school make their
 * own promises — so the map is built per school rather than once for the page. Only
 * `pending` rows are asked about: a submission already answered has no answer still due,
 * and a promise resolved for it would be a lookup spent on a date nothing displays.
 */
async function resolvePromises(
  items: EngineSubmission[],
): Promise<Map<string, Awaited<ReturnType<typeof buildSlaMap>>>> {
  const bySchool = new Map<string, string[]>();
  for (const item of items) {
    if (item.status !== 'pending' || item.schoolId === null) continue;
    const containers = bySchool.get(item.schoolId) ?? [];
    if (item.containerId !== null) containers.push(item.containerId);
    bySchool.set(item.schoolId, containers);
  }

  const built = await Promise.all(
    [...bySchool].map(async ([schoolId, containers]) => {
      // A promise nobody could be read costs the date, never the row (`sla-map.ts`).
      return [schoolId, await buildSlaMap(schoolId, containers)] as const;
    }),
  );
  return new Map(built);
}

/**
 * When an answer is due, or `null` where nobody promised one.
 *
 * Only on `pending`: a returned or approved submission has been answered, and a date
 * beside it would be a deadline for something that already happened.
 */
function expectedResponseBy(
  item: EngineSubmission,
  promises: Map<string, Awaited<ReturnType<typeof buildSlaMap>>>,
): string | null {
  if (item.status !== 'pending' || item.schoolId === null) return null;

  const hours = promises.get(item.schoolId)?.slaFor(item.containerId) ?? null;
  if (hours === null) return null;

  return new Date(new Date(item.submittedAt).getTime() + hours * HOUR_MS).toISOString();
}
