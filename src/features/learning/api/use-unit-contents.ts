'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { withTemplateTitles } from '../lib/unit-item-titles';
import type { UnitContentsResult } from '../types';
import { learningKeys } from './keys';

export function useUnitContents(moduleId: string) {
  const typeNames = useTranslations('Authoring.exercises.types');
  // Untitled exercises are named by their template in the reader's language (plan 91, 1.8-72).
  // A `select`, so the cache keeps the payload as served — other readers of it see the same.
  const select = useCallback(
    (data: UnitContentsResult) =>
      withTemplateTitles(data, (code) => {
        // A string from the server, so typed as one known key (the authoring screens do the same).
        const key = code as 'match_pairs';
        return typeNames.has(key) ? typeNames(key) : null;
      }),
    [typeNames],
  );
  return useQuery<UnitContentsResult>({
    queryKey: learningKeys.unitContents(moduleId),
    queryFn: async () => {
      const res = await fetch(`/api/learning/units/${encodeURIComponent(moduleId)}/contents`);
      if (res.status === 401) throw new Error('Unauthenticated');
      if (res.status === 404) throw new Error('Unit not found');
      if (!res.ok) throw new Error('Failed to load unit contents');
      return res.json() as Promise<UnitContentsResult>;
    },
    select,
    staleTime: 60_000,
    enabled: !!moduleId,
  });
}
