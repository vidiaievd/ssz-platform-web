import { describe, expect, it } from 'vitest';

import type { TakeVerdict } from './types';
import { whyLine } from './why-line';

const unmeasured = (unmeasured: TakeVerdict['unmeasured']): TakeVerdict => ({ measured: false, passed: null, key: null, unmeasured });

describe('whyLine', () => {
  it('«not heard» on a word said alone speaks of the word, in a frame of the phrase (plan 91, 1.8-155)', () => {
    expect(whyLine(unmeasured('not_heard'), false, false)).toBe('not_heard_alone');
    expect(whyLine(unmeasured('not_heard'), false, true)).toBe('not_heard');
  });

  it('other reasons are the same either way', () => {
    expect(whyLine(unmeasured('quiet'), false, false)).toBe('quiet');
    expect(whyLine(unmeasured('melody_unclear'), false, true)).toBe('melody_unclear');
  });

  it('says nothing when measured, without a reason, or beside a tone line', () => {
    expect(whyLine({ measured: true, passed: false, key: 'H:major', unmeasured: null }, false, false)).toBeNull();
    expect(whyLine(unmeasured(null), false, false)).toBeNull();
    expect(whyLine(null, false, false)).toBeNull();
    expect(whyLine(unmeasured('between_tones'), true, true)).toBeNull();
  });
});
