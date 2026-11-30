import { beforeEach, describe, expect, it } from 'vitest';

import type { SrsCard } from '../types';
import { useSrsSessionStore } from './srs-session-store';

function card(id: string): SrsCard {
  return {
    id,
    userId: 'u1',
    contentType: 'VOCABULARY_WORD',
    contentId: `c-${id}`,
    state: 'LEARNING',
    dueAt: '2026-11-30T09:00:00.000Z',
    stability: 2.3,
    difficulty: 2.1,
    scheduledDays: 0,
    reps: 1,
    lapses: 0,
    lastReviewedAt: null,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    predicted: [],
  };
}

const store = () => useSrsSessionStore.getState();

beforeEach(() => {
  store().reset();
});

describe('srs session store', () => {
  it('keeps the started queue when the due query refetches mid-session', () => {
    store().seed({ cards: [card('a'), card('b'), card('c')], dailyLimit: 250 });
    store().startSession();
    store().revealAnswer();
    store().advanceAfterRating('GOOD');

    // The refetch after the review no longer holds the card just rated.
    store().seed({ cards: [card('b'), card('c')], dailyLimit: 300 });

    expect(store().queue.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(store().queue[store().index]!.id).toBe('b');
    expect(store().dailyLimit).toBe(300);
  });

  it('takes the fresh queue on the entry screen', () => {
    store().seed({ cards: [card('a'), card('b')], dailyLimit: 250 });
    store().seed({ cards: [card('b')], dailyLimit: 250 });

    expect(store().queue.map((c) => c.id)).toEqual(['b']);
  });
});
