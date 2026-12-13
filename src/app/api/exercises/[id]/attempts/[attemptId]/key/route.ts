import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';
import type { AttemptStatus } from '@/features/student/exercises/types/attempts';
import { readAdvisory, readLearnerKey } from '@/features/student/self-review/parse';
import type { AttemptKeyResponse, SelfRating } from '@/features/student/self-review/types';

interface EngineAttempt {
  status: AttemptStatus;
  templateCode: string;
  key?: unknown;
  selfRating?: SelfRating | null;
  selfRatedAt?: string | null;
  advisory?: unknown;
  rubricSnapshot?: unknown;
}

/**
 * The author's answer for one closed free-form attempt, and the learner's own rating of it
 * (platform plan 91, steps 1a.3a / 1a.3c — read by the result card, step 1a.4).
 *
 * Six fields go out and nothing else: the engine's record also carries `submittedAnswer` and
 * `validationDetails`, which are not this card's business. The sixth is a model's advisory
 * review (plan 91, 1.8-91), copied field by field by `readAdvisory`; an essay's marks leave
 * named — by the rubric frozen on the attempt, else by the author's rubric in the key (the
 * engine sends no snapshot on work nobody grades). Whether the key may be shown is the
 * engine's rule (`learner-key.ts`, by the author's `showModel` / `showRefs`) — `key` is null
 * whenever it may not, so nothing is decided here. Ownership is the engine's too: someone
 * else's attempt comes back 404.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; attemptId: string }> },
) {
  const { id, attemptId } = await params;

  try {
    const attempt = await serverFetch<EngineAttempt>({
      service: 'exercises',
      path: `/exercises/${id}/attempts/${attemptId}`,
      method: 'GET',
    });
    return NextResponse.json({
      status: attempt.status,
      templateCode: attempt.templateCode,
      key: (attempt.key ?? null) as AttemptKeyResponse['key'],
      selfRating: attempt.selfRating ?? null,
      selfRatedAt: attempt.selfRatedAt ?? null,
      advisory: readAdvisory(attempt.advisory, criteriaOf(attempt)),
    } satisfies AttemptKeyResponse);
  } catch (e) {
    if (isAppError(e)) {
      if (e.code === 'unauthenticated') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      if (e.code === 'not_found' || e.code === 'forbidden') {
        return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });
      }
    }
    return NextResponse.json({ error: 'Failed to load the attempt' }, { status: 502 });
  }
}

/** The rubric's criteria by id and name: the attempt's frozen one, else the key's. */
function criteriaOf(attempt: EngineAttempt): Array<{ id: string; name: string }> {
  const snapshot = attempt.rubricSnapshot as { criteria?: unknown } | null | undefined;
  if (Array.isArray(snapshot?.criteria)) {
    return snapshot.criteria.flatMap((criterion: unknown) => {
      const { id, name } = (criterion ?? {}) as { id?: unknown; name?: unknown };
      return typeof id === 'string' ? [{ id, name: typeof name === 'string' ? name : '' }] : [];
    });
  }
  // Read for the rubric only: `templateCode` alone does not narrow the union (translate keys
  // carry any `translate_*` code), so the field is looked for directly.
  const key = readLearnerKey(attempt.key);
  const rubric = key !== null && 'rubric' in key ? key.rubric : null;
  if (rubric !== null) return rubric.map((c) => ({ id: c.id, name: c.name }));
  return [];
}
