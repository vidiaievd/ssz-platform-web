import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import type { GrammarCatalog } from '@/features/content/types';

/** The platform's grammar atoms of one language, topic by topic (plan 101). */
export async function GET(request: NextRequest) {
  const language = request.nextUrl.searchParams.get('language') ?? '';
  const locale = request.nextUrl.searchParams.get('locale') ?? 'en';
  if (language === '') {
    return NextResponse.json({ error: 'language is required' }, { status: 400 });
  }

  try {
    const catalog = await serverFetch<GrammarCatalog>({
      service: 'content',
      path: '/grammar-catalog',
      query: { language, locale },
    });
    return NextResponse.json(catalog);
  } catch (error) {
    const status = error instanceof AppError && error.code === 'unauthenticated' ? 401 : 502;
    return NextResponse.json({ error: 'The grammar catalogue could not be read' }, { status });
  }
}
