import { describe, expect, it, vi } from 'vitest';

import type { UnitContentsItem } from '@/features/learning';

vi.mock('@/lib/i18n/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const { pickEntryItem } = await import('./unit-entry-redirect');

const item = (id: string, status: UnitContentsItem['status'], lastScore?: number) =>
  ({ id, status, lastScore }) as UnitContentsItem;

describe('pickEntryItem', () => {
  it('opens what was begun first, then what is new, then what was done with mistakes', () => {
    const tried = item('tried', 'in_progress', 60);
    expect(pickEntryItem([tried, item('new', 'available'), item('begun', 'in_progress')])?.id).toBe('begun');
    expect(pickEntryItem([tried, item('new', 'available')])?.id).toBe('new');
    expect(pickEntryItem([item('done', 'completed'), tried])?.id).toBe('tried');
  });
});
