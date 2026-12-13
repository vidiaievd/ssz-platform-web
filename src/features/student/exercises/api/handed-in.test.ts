import { describe, expect, it } from 'vitest';

import { handedInFromStatus, handedInFromSubmit, ratesOwnWork } from './use-attempt';

describe('advisory work reads as the learner’s own to rate (plan 91, 1.8-91)', () => {
  const submit = {
    attemptId: 'a1',
    correct: false,
    score: null,
    requiresReview: true,
    feedback: { summary: '' },
  };

  it('a hand-in the model reads in advisory mode is `advised`, never «with the teacher»', () => {
    expect(handedInFromSubmit({ ...submit, reviewer: 'advisory' })).toBe('advised');
    expect(handedInFromSubmit({ ...submit, reviewer: 'none' })).toBe('unread');
  });

  it('read back later: NO_REVIEWER with an advisory record is `advised`, without one `unread`', () => {
    expect(handedInFromStatus('NO_REVIEWER', null, { status: 'pending' })).toBe('advised');
    expect(handedInFromStatus('NO_REVIEWER', null, null)).toBe('unread');
    expect(handedInFromStatus('NO_REVIEWER', null)).toBe('unread');
  });

  it('both are rated by the learner', () => {
    expect(ratesOwnWork('advised')).toBe(true);
    expect(ratesOwnWork('unread')).toBe(true);
    expect(ratesOwnWork('dropped')).toBe(false);
    expect(ratesOwnWork(null)).toBe(false);
  });
});
