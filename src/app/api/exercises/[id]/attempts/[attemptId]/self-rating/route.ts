import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';
import { SELF_RATINGS, type SelfRatingResponse } from '@/features/student/self-review/types';

/**
 * The learner rates free-form work nobody reviews (platform plan 91, step 1a.3c): GOOD / HARD /
 * AGAIN, once, on their own `NO_REVIEWER` attempt. The rating goes to spaced repetition only.
 *
 * The engine's two refusals travel with their codes, so the card can tell a rating another tab
 * already gave (`ALREADY_RATED { rating, ratedAt }` — taken as the answer) from an attempt that
 * is not the learner's to rate (`NOT_SELF_RATABLE { status }`).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attemptId: string }> },
) {
  const { id, attemptId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const rating = (body as { rating?: unknown } | null)?.rating;
  if (typeof rating !== 'string' || !(SELF_RATINGS as readonly string[]).includes(rating)) {
    return NextResponse.json({ error: '"rating" must be GOOD, HARD or AGAIN' }, { status: 400 });
  }

  try {
    const data = await serverFetch<SelfRatingResponse>({
      service: 'exercises',
      path: `/exercises/${id}/attempts/${attemptId}/self-rating`,
      method: 'POST',
      body: { rating },
    });
    return NextResponse.json(data);
  } catch (e) {
    if (isAppError(e)) {
      if (e.code === 'unauthenticated') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      if (e.code === 'not_found' || e.code === 'forbidden') {
        return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });
      }
      if (e.code === 'conflict') {
        const d = (e.details ?? {}) as {
          code?: unknown;
          rating?: unknown;
          ratedAt?: unknown;
          status?: unknown;
        };
        return NextResponse.json(
          {
            error: 'Cannot rate this attempt',
            code: typeof d.code === 'string' ? d.code : 'NOT_SELF_RATABLE',
            ...(typeof d.rating === 'string' ? { rating: d.rating } : {}),
            ...(typeof d.ratedAt === 'string' ? { ratedAt: d.ratedAt } : {}),
            ...(typeof d.status === 'string' ? { status: d.status } : {}),
          },
          { status: 409 },
        );
      }
    }
    return NextResponse.json({ error: 'Could not save the rating' }, { status: 502 });
  }
}
