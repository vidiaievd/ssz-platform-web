import { describe, expect, it } from 'vitest';

import { postRegisterPath } from './post-register-path';

// Plan 91, finding 1.8-4: the learner was sent to /student, a signed-in page, and landed on the login form.
describe('postRegisterPath', () => {
  it('sends a self-study learner to the check-your-email screen', () => {
    expect(postRegisterPath({ kind: 'explore' })).toBe('/verify-email');
  });

  it('sends an invited learner there too', () => {
    expect(postRegisterPath({ kind: 'invited', token: 't' })).toBe('/verify-email');
  });

  it('keeps the school page as the place to land after confirming', () => {
    expect(postRegisterPath({ kind: 'join_school', schoolSlug: 'nordick' })).toBe(
      '/verify-email?next=%2Fs%2Fnordick%3Fregistered%3Dtrue',
    );
  });
});
