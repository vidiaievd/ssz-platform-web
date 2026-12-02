// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';

import { clearSessionOpen, hasOpenSession, markSessionOpen } from './open-session-mark';

const NOW = Date.parse('2026-12-01T10:00:00.000Z');

describe('open session mark', () => {
  beforeEach(() => window.localStorage.clear());

  it('holds until the engine’s expiry', () => {
    markSessionOpen('a1', '2026-12-01T16:00:00.000Z');
    expect(hasOpenSession(NOW)).toBe(true);
    expect(hasOpenSession(Date.parse('2026-12-01T16:00:01.000Z'))).toBe(false);
  });

  it('is gone once cleared, and not trusted without an expiry or when unreadable', () => {
    markSessionOpen('a1', '2026-12-01T16:00:00.000Z');
    clearSessionOpen();
    expect(hasOpenSession(NOW)).toBe(false);
    markSessionOpen('a1', null);
    expect(hasOpenSession(NOW)).toBe(false);
    window.localStorage.setItem('ssz:sound-session:open', '{not json');
    expect(hasOpenSession(NOW)).toBe(false);
  });
});
