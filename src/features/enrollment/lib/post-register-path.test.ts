import { describe, expect, it } from 'vitest';

import { postVerifyNext } from './post-register-path';

// Plan 91, finding 1.8-4: the learner was sent to /student, a signed-in page, and landed on the login form.
describe('postVerifyNext', () => {
  it('a self-study learner goes to the role’s own start', () => {
    expect(postVerifyNext({ kind: 'explore' })).toBeUndefined();
  });

  it('an invited learner follows the accepted invite', () => {
    expect(postVerifyNext({ kind: 'invited', token: 't' })).toBeUndefined();
  });

  it('keeps the school page as the place to land after confirming', () => {
    expect(postVerifyNext({ kind: 'join_school', schoolSlug: 'nordick' })).toBe('/s/nordick?registered=true');
  });
});
