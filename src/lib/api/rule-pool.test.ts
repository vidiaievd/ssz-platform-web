import { describe, expect, it, vi } from 'vitest';

const serverFetch = vi.fn();
vi.mock('@/lib/api/server-fetcher', () => ({
  serverFetch: (...args: unknown[]) => serverFetch(...args),
}));

const { readRulePool } = await import('./rule-pool');

describe('readRulePool', () => {
  it('reads every page, never asking for more than the service gives', async () => {
    serverFetch
      .mockResolvedValueOnce({ items: [{ exerciseId: 'a' }], totalPages: 2 })
      .mockResolvedValueOnce({ items: [{ exerciseId: 'b' }], totalPages: 2 });

    await expect(readRulePool('rule-1')).resolves.toEqual([
      { exerciseId: 'a' },
      { exerciseId: 'b' },
    ]);
    expect(serverFetch).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: { page: '2', limit: '100' } }),
    );
  });
});
