import { NextResponse } from 'next/server';

import { AppError } from '@/lib/errors';

/** A backend failure as a BFF answer: the status the client can act on, one sentence. */
export function bffError(error: unknown, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: statusOf(error) });
}

function statusOf(error: unknown): number {
  if (!(error instanceof AppError)) return 502;
  if (error.code === 'unauthenticated') return 401;
  if (error.code === 'forbidden') return 403;
  if (error.code === 'not_found') return 404;
  if (error.code === 'validation') return 422;
  return 502;
}
