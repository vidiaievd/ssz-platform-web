import 'server-only';

import { serverFetch } from '@/lib/api/server-fetcher';

/**
 * Languages with a published public course (content `GET catalog/languages`, plan 97, Р14) —
 * the only ones the questionnaire offers to study; most courses first. `null` = unreadable.
 */
export async function getCatalogLanguages(): Promise<string[] | null> {
  try {
    const answer = await serverFetch<{ languages: Array<{ code: string; courses: number }> }>({
      service: 'content',
      path: '/catalog/languages',
    });
    return answer.languages.map((l) => l.code);
  } catch {
    return null;
  }
}
