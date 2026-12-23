'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

/** One atom «grammar in this text» names, with the rules that teach it (plan 101). */
export interface TextGrammarExample {
  atomId: string;
  title: string | null;
  broken: boolean;
  rules: { ruleId: string; title: string }[];
}

async function readList<T>(url: string): Promise<T[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to read ${url}`);
  return res.json() as Promise<T[]>;
}

export function useTextGrammar(lessonId: string | null) {
  const locale = useLocale();
  return useQuery({
    queryKey: ['reader', 'grammar-examples', lessonId, locale],
    queryFn: () =>
      readList<TextGrammarExample>(
        `/api/content/lessons/${lessonId}/grammar-examples?locale=${locale}`,
      ),
    enabled: lessonId !== null,
    staleTime: 60_000,
  });
}

/** The ids of the exercises written to a text, or pooled by a rule. */
export function useRelatedExerciseIds(kind: 'text' | 'rule', materialId: string) {
  return useQuery({
    queryKey: ['reader', 'related-exercises', kind, materialId],
    queryFn: async () => {
      const url =
        kind === 'text'
          ? `/api/content/lessons/${materialId}/exercises`
          : `/api/content/grammar-rules/${materialId}/pool`;
      return (await readList<{ exerciseId: string }>(url)).map((entry) => entry.exerciseId);
    },
    staleTime: 60_000,
  });
}
