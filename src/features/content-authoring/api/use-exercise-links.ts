'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

import type {
  ExerciseTextLink,
  GrammarExample,
  LessonExerciseLink,
  RulePoolEntry,
} from '../types';

import { authoringKeys } from './keys';

/**
 * What an exercise is written to, and what a text shows (plan 101, K1).
 *
 * «To a rule» is the rule's exercise pool; «to a text» is a relation of the lesson. Both are
 * optional and independent: one exercise may carry both.
 */

async function readList<T>(url: string): Promise<T[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to read ${url}`);
  return res.json() as Promise<T[]>;
}

async function send(url: string, method: 'PUT' | 'DELETE', body?: unknown): Promise<void> {
  const res = await fetch(url, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!res.ok) throw new Error(`Failed to write ${url}`);
}

export function useExerciseTexts(exerciseId: string) {
  return useQuery({
    queryKey: authoringKeys.exerciseTexts(exerciseId),
    queryFn: () => readList<ExerciseTextLink>(`/api/content/exercises/${exerciseId}/texts`),
    enabled: exerciseId !== '',
  });
}

export function useLessonExercises(lessonId: string) {
  return useQuery({
    queryKey: authoringKeys.lessonExercises(lessonId),
    queryFn: () => readList<LessonExerciseLink>(`/api/content/lessons/${lessonId}/exercises`),
    enabled: lessonId !== '',
  });
}

export function useRulePool(ruleId: string) {
  return useQuery({
    queryKey: authoringKeys.rulePool(ruleId),
    queryFn: () => readList<RulePoolEntry>(`/api/content/grammar-rules/${ruleId}/pool`),
    enabled: ruleId !== '',
  });
}

/** Link or unlink one exercise and one text. */
export function useSetTextLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      lessonId,
      exerciseId,
      linked,
    }: {
      lessonId: string;
      exerciseId: string;
      linked: boolean;
    }) =>
      send(
        `/api/content/lessons/${lessonId}/exercises/${exerciseId}`,
        linked ? 'PUT' : 'DELETE',
      ),
    onSettled: (_data, _error, { lessonId, exerciseId }) => {
      void queryClient.invalidateQueries({ queryKey: authoringKeys.exerciseTexts(exerciseId) });
      void queryClient.invalidateQueries({ queryKey: authoringKeys.lessonExercises(lessonId) });
    },
  });
}

/** The same link from the rule's side: its exercise pool. */
export function useSetRuleLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      ruleId,
      exerciseId,
      linked,
    }: {
      ruleId: string;
      exerciseId: string;
      linked: boolean;
    }) => {
      if (!linked) return send(`/api/content/grammar-rules/${ruleId}/pool/${exerciseId}`, 'DELETE');
      const res = await fetch(`/api/content/grammar-rules/${ruleId}/pool`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId }),
      });
      // Already there: the state the author asked for.
      if (!res.ok && res.status !== 409) throw new Error('Failed to add to the pool');
    },
    onSettled: (_data, _error, { ruleId, exerciseId }) => {
      void queryClient.invalidateQueries({ queryKey: authoringKeys.rulePool(ruleId) });
      void queryClient.invalidateQueries({
        queryKey: authoringKeys.exerciseRuleLinks(exerciseId),
      });
    },
  });
}

/** Names of catalogue atoms follow the reader's language. */
export function useGrammarExamples(lessonId: string) {
  const locale = useLocale();
  return useQuery({
    queryKey: [...authoringKeys.grammarExamples(lessonId), locale],
    queryFn: () =>
      readList<GrammarExample>(
        `/api/content/lessons/${lessonId}/grammar-examples?locale=${locale}`,
      ),
    enabled: lessonId !== '',
  });
}

export function useSetGrammarExamples(lessonId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (atomIds: string[]) =>
      send(`/api/content/lessons/${lessonId}/grammar-examples`, 'PUT', { atomIds }),
    // Returned, so the next write is not built on the list from before this one.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: authoringKeys.grammarExamples(lessonId) }),
  });
}
