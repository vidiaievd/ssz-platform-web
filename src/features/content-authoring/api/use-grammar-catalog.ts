'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

import type { GrammarCatalog, GrammarCatalogAtom } from '@/features/content/types';

import { courseKeyOf } from '../lib/grammar-catalog';
import { authoringKeys } from './keys';
import { AtomKeyTakenError } from './use-grammar-atoms';

/**
 * The grammar catalogue of a language (plan 101), named in the reader's UI language. It changes
 * only by a platform seed, so it is kept as long as the server keeps it.
 */
export function useGrammarCatalog(language: string) {
  const locale = useLocale();
  return useQuery<GrammarCatalog>({
    queryKey: authoringKeys.grammarCatalog(language, locale),
    queryFn: async () => {
      const query = new URLSearchParams({ language, locale });
      const res = await fetch(`/api/content/grammar-catalog?${query}`);
      if (!res.ok) throw new Error('Failed to read the grammar catalogue');
      return res.json() as Promise<GrammarCatalog>;
    },
    enabled: language !== '',
    staleTime: 10 * 60_000,
  });
}

const linkPath = (ruleId: string, atomId: string) =>
  `/api/content/grammar-rules/${ruleId}/atoms/${atomId}/catalog-link`;

async function link(ruleId: string, atomId: string, catalogAtomId: string): Promise<void> {
  const res = await fetch(linkPath(ruleId, atomId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ catalogAtomId }),
  });
  if (!res.ok) throw new Error('Failed to link the atom');
}

/** Link (`catalogAtomId`) or unlink (`null`) an atom of this rule. */
export function useSetCatalogLink(ruleId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      atomId,
      catalogAtomId,
    }: {
      atomId: string;
      catalogAtomId: string | null;
    }) => {
      if (catalogAtomId !== null) return link(ruleId, atomId, catalogAtomId);
      const res = await fetch(linkPath(ruleId, atomId), { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to unlink the atom');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: authoringKeys.grammarAtoms(ruleId) });
    },
  });
}

/**
 * A new atom of this rule taken from the catalogue: created in the course, then linked. If the
 * link fails the atom is retired again, so no unlinked twin of a catalogue atom is left behind.
 */
export function useAddCatalogAtom(ruleId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (atom: GrammarCatalogAtom) => {
      const res = await fetch(`/api/content/grammar-rules/${ruleId}/atoms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: courseKeyOf(atom.atomId),
          title: atom.title,
          track: 'grammar',
          description: atom.summary || undefined,
        }),
      });
      if (res.status === 409) throw new AtomKeyTakenError();
      if (!res.ok) throw new Error('Failed to add the atom');
      const { atomId } = (await res.json()) as { atomId: string };

      try {
        await link(ruleId, atomId, atom.atomId);
      } catch (error) {
        await fetch(`/api/content/grammar-rules/${ruleId}/atoms/${atomId}`, { method: 'DELETE' });
        throw error;
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: authoringKeys.grammarAtoms(ruleId) });
    },
  });
}
