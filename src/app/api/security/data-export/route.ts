import { NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';
import type { DataExport, MyDataExport } from '@/features/account/types/data-export';

/**
 * «Download my data» (plan 96, step 19): the learner's latest archive request and when they may
 * ask again (GET), and a new request (POST). operations-service `me/data-export`; it answers
 * about the signed-in user only.
 */
export async function GET() {
  try {
    const data = await serverFetch<MyDataExport>({ service: 'operations', path: '/me/data-export' });
    return NextResponse.json(data);
  } catch (e) {
    if (isAppError(e) && e.code === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Data export unavailable' }, { status: 502 });
  }
}

export async function POST() {
  try {
    const data = await serverFetch<DataExport>({
      service: 'operations',
      path: '/me/data-export',
      method: 'POST',
      expectedErrorStatuses: [429],
    });
    return NextResponse.json(data, { status: 202 });
  } catch (e) {
    if (isAppError(e) && e.code === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (isAppError(e) && e.code === 'rate_limited') {
      const details = (e.details ?? {}) as { nextAllowedAt?: unknown };
      return NextResponse.json(
        {
          code: 'EXPORT_RATE_LIMITED',
          nextAllowedAt: typeof details.nextAllowedAt === 'string' ? details.nextAllowedAt : null,
        },
        { status: 429 },
      );
    }
    return NextResponse.json({ error: 'Data export unavailable' }, { status: 502 });
  }
}
