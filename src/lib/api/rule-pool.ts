import { serverFetch } from '@/lib/api/server-fetcher';

export interface PoolPageEntry {
  exerciseId: string;
}

/** The whole exercise pool of a rule: the service pages it, at most 100 at a time. */
export async function readRulePool<T extends PoolPageEntry>(ruleId: string): Promise<T[]> {
  const entries: T[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const answer = await serverFetch<{ items: T[]; totalPages: number }>({
      service: 'content',
      path: `/grammar-rules/${ruleId}/pool`,
      query: { page: String(page), limit: '100' },
    });
    entries.push(...answer.items);
    totalPages = answer.totalPages;
    page += 1;
  } while (page <= totalPages);
  return entries;
}
