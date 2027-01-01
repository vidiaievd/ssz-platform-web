import { NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import type { LessonReaderContent } from '@/features/content/types';

/** The reader's one-request view of a lesson — what a dialogue page is drawn from. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { searchParams } = request.nextUrl;
  const studentNativeLanguage = searchParams.get('nativeLanguage');
  const studentCurrentLevel = searchParams.get('level');
  if (!studentNativeLanguage || !studentCurrentLevel) {
    return NextResponse.json(
      { error: 'nativeLanguage and level query params are required' },
      { status: 400 },
    );
  }

  try {
    const data = await serverFetch<LessonReaderContent>({
      service: 'content',
      path: `/lessons/${id}/reader`,
      query: { studentNativeLanguage, studentCurrentLevel },
    });
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof AppError && e.code === 'not_found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to fetch the lesson' }, { status: 502 });
  }
}
