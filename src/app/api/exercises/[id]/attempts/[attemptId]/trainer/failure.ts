import { NextResponse } from 'next/server';

import { isAppError } from '@/lib/errors';

/** The engine's refusals of a trainer route, as statuses the screen tells apart. */
export function trainerFailure(e: unknown, fallback: string): NextResponse {
  if (isAppError(e)) {
    if (e.code === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (e.code === 'forbidden') {
      return NextResponse.json({ error: 'Not your attempt' }, { status: 403 });
    }
    if (e.code === 'not_found') {
      return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });
    }
    if (e.code === 'validation') {
      return NextResponse.json({ error: 'No trainer for this exercise' }, { status: 422 });
    }
    if (e.code === 'upstream_unavailable') {
      return NextResponse.json({ error: 'Trainer unavailable' }, { status: 503 });
    }
  }
  return NextResponse.json({ error: fallback }, { status: 502 });
}
