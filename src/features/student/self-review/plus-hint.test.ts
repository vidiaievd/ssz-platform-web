import { describe, expect, it } from 'vitest';

import { CLOSED_KEY, closePlusHint, takePlusHint, type KeyValueStore } from './plus-hint';

const DAY = 24 * 60 * 60 * 1000;
const SETTINGS = { perSession: 1, quietDays: 14 };

function store(): KeyValueStore & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('the quiet line about paid AI review', () => {
  it('goes on one result card per session, and stays on that card', () => {
    const stores = { session: store(), local: store() };
    expect(takePlusHint('a1', stores, 0, SETTINGS)).toBe(true);
    expect(takePlusHint('a1', stores, 1, SETTINGS)).toBe(true);
    expect(takePlusHint('a2', stores, 2, SETTINGS)).toBe(false);
  });

  it('a new session may carry it again', () => {
    const local = store();
    expect(takePlusHint('a1', { session: store(), local }, 0, SETTINGS)).toBe(true);
    expect(takePlusHint('a2', { session: store(), local }, 0, SETTINGS)).toBe(true);
  });

  it('once closed, it stays away for the quiet days and comes back after', () => {
    const local = store();
    const T0 = Date.UTC(2026, 10, 29);
    closePlusHint(local, T0);
    expect(local.data[CLOSED_KEY]).toBe(String(T0));
    expect(takePlusHint('a1', { session: store(), local }, T0 + 13 * DAY, SETTINGS)).toBe(false);
    expect(takePlusHint('a1', { session: store(), local }, T0 + 14 * DAY, SETTINGS)).toBe(true);
  });

  it('a session cap of 0 switches it off', () => {
    expect(
      takePlusHint('a1', { session: store(), local: store() }, 0, { perSession: 0, quietDays: 14 }),
    ).toBe(false);
  });

  it('a storage that throws gives no line', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(takePlusHint('a1', { session: broken, local: broken }, 0, SETTINGS)).toBe(false);
  });
});
