import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';

import { trainerFailure } from '../../../failure';

/** The first reference of a word is synthesized while the learner waits: seconds. */
const REFERENCE_TIMEOUT_MS = 30_000;

/**
 * A passage word's reference (platform plan 95, step 4): the word alone by Azure Finn, made once
 * for everyone — a signed link to the clip with its length, waveform and sounds, or `none` with
 * why. Only a word of the attempt's own passage is answered (422 otherwise): the platform pays.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attemptId: string; word: string }> },
) {
  const { id, attemptId, word } = await params;
  const itemId = request.nextUrl.searchParams.get('itemId');
  if (itemId === null || itemId === '') {
    return NextResponse.json({ error: '"itemId" is required' }, { status: 400 });
  }
  try {
    const data = await serverFetch({
      service: 'exercises',
      // `word` arrives decoded; it goes up encoded again — «blå» and «Ålesund» are words too.
      path: `/exercises/${id}/attempts/${attemptId}/trainer/words/${encodeURIComponent(word)}/reference`,
      query: { itemId },
      timeoutMs: REFERENCE_TIMEOUT_MS,
      expectedErrorStatuses: [403, 404, 422, 503],
    });
    return NextResponse.json(data);
  } catch (e) {
    return trainerFailure(e, 'Could not get the reference');
  }
}
