import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';

/**
 * The names of the platform's speech tasks (plan 103), for the marks of an AI review. Only key
 * and title go out: the map's sample phrases are not for a screen that shows a result.
 */
export async function GET(request: NextRequest) {
  const language = request.nextUrl.searchParams.get('language') ?? '';
  const locale = request.nextUrl.searchParams.get('locale') ?? 'en';
  if (!/^[a-z]{2,3}$/i.test(language) || !/^[a-z]{2}$/i.test(locale)) {
    return NextResponse.json({ error: 'Invalid language' }, { status: 400 });
  }

  try {
    const data = await serverFetch<{ tasks: { key: string; title: string }[] }>({
      service: 'content',
      path: `/speech-tasks?language=${language}&locale=${locale}`,
      method: 'GET',
    });
    return NextResponse.json({ tasks: data.tasks.map(({ key, title }) => ({ key, title })) });
  } catch (e) {
    if (isAppError(e) && e.code === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to load speech tasks' }, { status: 502 });
  }
}
