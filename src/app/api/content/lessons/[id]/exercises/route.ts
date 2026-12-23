import { NextResponse } from 'next/server';

import { bffError } from '@/lib/api/bff-error';
import { serverFetch } from '@/lib/api/server-fetcher';

// The exercises written to one text (plan 101, K1).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    return NextResponse.json(
      await serverFetch<unknown>({ service: 'content', path: `/lessons/${id}/exercises` }),
    );
  } catch (error) {
    return bffError(error, 'The exercises of this text could not be read');
  }
}
