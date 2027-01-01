import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';

import { readAdvisory } from '../parse';

/**
 * «I said something else» on a remark, «I disagree» on a speech task's mark (plan 104). `index`
 * is the row's place in the review. A remark of rated work is refused (409): its rule has gone
 * to the cards. The answer is the whole review as the screen reads it.
 */
export async function putDispute(
  request: NextRequest,
  params: Promise<{ id: string; attemptId: string; index: string }>,
  row: 'remarks' | 'speech-marks',
): Promise<NextResponse> {
  const { id, attemptId, index } = await params;
  const body = (await request.json().catch(() => null)) as { disputed?: unknown } | null;
  if (!/^\d{1,3}$/.test(index) || typeof body?.disputed !== 'boolean') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  try {
    const data = await serverFetch<unknown>({
      service: 'exercises',
      path: `/exercises/${id}/attempts/${attemptId}/advisory/${row}/${index}`,
      method: 'PUT',
      body: { disputed: body.disputed },
    });
    return NextResponse.json(readAdvisory(data));
  } catch (e) {
    if (isAppError(e)) {
      if (e.code === 'unauthenticated') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      if (e.code === 'not_found' || e.code === 'forbidden') {
        return NextResponse.json({ error: 'Review not found' }, { status: 404 });
      }
      if (e.code === 'conflict') {
        return NextResponse.json({ error: 'Already rated' }, { status: 409 });
      }
    }
    return NextResponse.json({ error: 'Could not save' }, { status: 502 });
  }
}
