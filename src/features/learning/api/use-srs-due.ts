'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

import type { SrsDueResponse } from '../types';
import { learningKeys } from './keys';

/**
 * The due queue. `withTitles` — the review screen, which lists the exercises to repeat by name
 * (one content read per exercise); the home cards only count them.
 */
export function useSrsDue(options?: { enabled?: boolean; withTitles?: boolean }) {
  // The server resolves each card's translation into this language.
  const locale = useLocale();
  const titles = options?.withTitles === true;

  return useQuery<SrsDueResponse>({
    queryKey: [...learningKeys.srsDue(), locale, titles ? 'titles' : 'counts'],
    queryFn: async () => {
      const res = await fetch(
        `/api/learning/srs/due?language=${encodeURIComponent(locale)}${titles ? '&titles=1' : ''}`,
      );
      if (res.status === 401) throw new Error('Unauthenticated');
      if (!res.ok) throw new Error('Failed to fetch SRS queue');
      return res.json() as Promise<SrsDueResponse>;
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
    enabled: options?.enabled ?? true,
  });
}
