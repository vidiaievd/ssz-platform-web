import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';

import { atomErrorResponse } from '../../errors';

type Params = { params: Promise<{ id: string; atomId: string }> };

const PATH = (id: string, atomId: string) => `/grammar-rules/${id}/atoms/${atomId}/catalog-link`;

/**
 * Link an atom to the platform's catalogue (plan 101). The first link also moves what learners
 * already know about the atom, and that cannot be undone — the panel says so before calling.
 */
export async function PUT(request: NextRequest, { params }: Params) {
  const { id, atomId } = await params;
  const body = (await request.json()) as { catalogAtomId?: unknown };
  if (typeof body.catalogAtomId !== 'string' || body.catalogAtomId === '') {
    return NextResponse.json({ error: 'catalogAtomId is required' }, { status: 400 });
  }

  try {
    await serverFetch({
      service: 'content',
      path: PATH(id, atomId),
      method: 'PUT',
      body: { catalogAtomId: body.catalogAtomId },
    });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return atomErrorResponse(e, 'Failed to link the atom');
  }
}

/** New answers stay with the course atom again; what moved stays on the catalogue one. */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id, atomId } = await params;

  try {
    await serverFetch({ service: 'content', path: PATH(id, atomId), method: 'DELETE' });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return atomErrorResponse(e, 'Failed to unlink the atom');
  }
}
