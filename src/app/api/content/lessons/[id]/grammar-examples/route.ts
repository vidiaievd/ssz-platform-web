import { type NextRequest, NextResponse } from 'next/server';

import { bffError } from '@/lib/api/bff-error';
import { serverFetch } from '@/lib/api/server-fetcher';

type Params = { params: Promise<{ id: string }> };

// «Grammar in this text» (plan 101, step 37): an author's note, at most three atoms.
export async function GET(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const locale = request.nextUrl.searchParams.get('locale') ?? undefined;
  try {
    return NextResponse.json(
      await serverFetch<unknown>({
        service: 'content',
        path: `/lessons/${id}/grammar-examples`,
        query: { locale },
      }),
    );
  } catch (error) {
    return bffError(error, 'The grammar of this text could not be read');
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { atomIds?: unknown } | null;
  const atomIds = body?.atomIds;
  if (!Array.isArray(atomIds) || !atomIds.every((atomId) => typeof atomId === 'string')) {
    return NextResponse.json({ error: 'atomIds is required' }, { status: 400 });
  }
  try {
    await serverFetch({
      service: 'content',
      path: `/lessons/${id}/grammar-examples`,
      method: 'PUT',
      body: { atomIds },
    });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return bffError(error, 'The grammar of this text could not be saved');
  }
}
