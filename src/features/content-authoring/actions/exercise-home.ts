'use server';

import { revalidatePath } from 'next/cache';

import { serverFetch } from '@/lib/api/server-fetcher';
import { tryAction } from '@/lib/result';

import { assignItemSection, listDraftItems, reorderDraftItems } from '../lib/container-items';
import { placeAfterHome, type ExerciseHome } from '../lib/exercise-home';

/**
 * Writes a just-created exercise to the material it was created for (plan 101, step 39):
 * the link, the atom when one was named, and the row's place next to that material.
 * `keepPlace` is for an author who already chose a section.
 */
export async function settleNewExerciseAction(
  moduleContainerId: string,
  created: { exerciseId: string; itemId: string },
  home: ExerciseHome,
  keepPlace: boolean,
) {
  return tryAction(async () => {
    const { exerciseId, itemId } = created;

    if (home.kind === 'text') {
      await serverFetch({
        service: 'content',
        path: `/lessons/${home.id}/exercises/${exerciseId}`,
        method: 'PUT',
      });
    } else {
      await serverFetch({
        service: 'content',
        path: `/grammar-rules/${home.id}/pool`,
        method: 'POST',
        body: { exerciseId },
      });
    }

    if (home.atomId) {
      await serverFetch({
        service: 'content',
        path: `/exercises/${exerciseId}/targets`,
        method: 'PUT',
        body: {
          itemKey: null,
          targets: [{ atomType: 'grammar_rule_atom', atomId: home.atomId, role: 'focus' }],
        },
      });
    }

    if (!keepPlace) {
      type Entry = { exerciseId: string };
      // The text's links come as a list, the rule's pool as a page.
      const linked =
        home.kind === 'text'
          ? await serverFetch<Entry[]>({ service: 'content', path: `/lessons/${home.id}/exercises` })
          : (
              await serverFetch<{ items: Entry[] }>({
                service: 'content',
                path: `/grammar-rules/${home.id}/pool`,
                query: { limit: '500' },
              })
            ).items;
      const place = placeAfterHome(
        await listDraftItems(moduleContainerId),
        itemId,
        home.id,
        new Set(linked.map((entry) => entry.exerciseId)),
      );
      if (place) {
        if (place.sectionId) {
          await assignItemSection(moduleContainerId, itemId, place.sectionId);
        }
        await reorderDraftItems(moduleContainerId, place.orderedItemIds);
      }
    }

    revalidatePath(`/school/content/${moduleContainerId}`);
  });
}
