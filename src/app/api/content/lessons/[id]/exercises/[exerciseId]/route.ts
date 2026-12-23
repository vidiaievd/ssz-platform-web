import { NextResponse } from 'next/server';

import { bffError } from '@/lib/api/bff-error';
import { serverFetch } from '@/lib/api/server-fetcher';

type Params = { params: Promise<{ id: string; exerciseId: string }> };

async function write({ params }: Params, method: 'PUT' | 'DELETE') {
  const { id, exerciseId } = await params;
  try {
    await serverFetch({
      service: 'content',
      path: `/lessons/${id}/exercises/${exerciseId}`,
      method,
    });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return bffError(error, 'The link between the text and the exercise could not be changed');
  }
}

export function PUT(_request: Request, context: Params) {
  return write(context, 'PUT');
}

export function DELETE(_request: Request, context: Params) {
  return write(context, 'DELETE');
}
