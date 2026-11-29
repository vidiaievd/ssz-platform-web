import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';
import type { AttemptStatus } from '@/features/student/exercises/types/attempts';
import type { AttemptKeyResponse, SelfRating } from '@/features/student/self-review/types';

interface EngineAttempt {
  status: AttemptStatus;
  templateCode: string;
  key?: unknown;
  selfRating?: SelfRating | null;
  selfRatedAt?: string | null;
}

/**
 * The author's answer for one closed free-form attempt, and the learner's own rating of it
 * (platform plan 91, steps 1a.3a / 1a.3c — read by the result card, step 1a.4).
 *
 * Five fields go out and nothing else: the engine's record also carries `submittedAnswer` and
 * `validationDetails`, which are not this card's business. Whether the key may be shown is the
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
