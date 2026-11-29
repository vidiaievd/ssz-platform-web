import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';

import { trainerFailure } from './failure';

/**
 * The words the pronunciation trainer of a reading offers (platform plan 95, step 4): weak ones
 * first, function words left out. The engine decides everything; this route only names its
 * refusals — 403 not the learner's attempt, 404 no such attempt, 422 not a reading aloud, 503
 * the passage words could not be read now.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; attemptId: string }> },
) {
  const { id, attemptId } = await params;
  try {
    const data = await serverFetch({
      service: 'exercises',
      path: `/exercises/${id}/attempts/${attemptId}/trainer`,
      expectedErrorStatuses: [403, 404, 422, 503],
    });
    return NextResponse.json(data);
  } catch (e) {
    return trainerFailure(e, 'Could not load the words');
  }
}
