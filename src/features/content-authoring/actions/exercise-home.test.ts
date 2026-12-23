import { beforeEach, describe, expect, it, vi } from 'vitest';

const serverFetch = vi.fn();
vi.mock('@/lib/api/server-fetcher', () => ({
  serverFetch: (...args: unknown[]) => serverFetch(...args),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../lib/container-items', () => ({
  listDraftItems: vi.fn(),
  reorderDraftItems: vi.fn(),
  assignItemSection: vi.fn(),
}));

const { settleNewExerciseAction } = await import('./exercise-home');
const { listDraftItems, reorderDraftItems, assignItemSection } =
  await import('../lib/container-items');

const row = (id: string, itemId: string, position: number, sectionId: string | null) =>
  ({ id, itemId, position, sectionId }) as never;

beforeEach(() => {
  serverFetch.mockReset();
  vi.mocked(listDraftItems).mockResolvedValue([
    row('r1', 'rule-1', 0, 'grammar'),
    row('r2', 'ex-old', 1, 'practice'),
    row('r3', 'other', 2, null),
    row('new', 'ex-new', 3, null),
  ]);
  vi.mocked(reorderDraftItems).mockReset();
  vi.mocked(assignItemSection).mockReset();
});

describe('settleNewExerciseAction', () => {
  it('reads the pool as a page, links the atom and places the row', async () => {
    serverFetch.mockImplementation(({ method }: { method?: string }) =>
      Promise.resolve(method ? {} : { items: [{ exerciseId: 'ex-old' }], totalPages: 1 }),
    );

    const result = await settleNewExerciseAction(
      'module-1',
      { exerciseId: 'ex-new', itemId: 'new' },
      { kind: 'rule', id: 'rule-1', title: 'Passiv', atomId: 'atom-1' },
      false,
    );

    expect(result.ok).toBe(true);
    expect(serverFetch).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/grammar-rules/rule-1/pool', method: 'POST' }),
    );
    expect(serverFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        path: '/exercises/ex-new/targets',
        body: {
          itemKey: null,
          targets: [{ atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'focus' }],
        },
      }),
    );
    expect(assignItemSection).toHaveBeenCalledWith('module-1', 'new', 'practice');
    expect(reorderDraftItems).toHaveBeenCalledWith('module-1', ['r1', 'r2', 'new', 'r3']);
  });

  it('only links when the author chose the section', async () => {
    serverFetch.mockResolvedValue({});

    await settleNewExerciseAction(
      'module-1',
      { exerciseId: 'ex-new', itemId: 'new' },
      { kind: 'text', id: 'lesson-1', title: 'Butikken' },
      true,
    );

    expect(serverFetch).toHaveBeenCalledTimes(1);
    expect(reorderDraftItems).not.toHaveBeenCalled();
  });
});
