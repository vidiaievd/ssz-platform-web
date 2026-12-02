import { describe, expect, it } from 'vitest';

import { narrationParagraph } from './narration-progress';

describe('narrationParagraph', () => {
  it('is null before the recording starts or while its length is unknown', () => {
    expect(narrationParagraph([10, 10], { started: false, position: 5, duration: 10 })).toBeNull();
    expect(narrationParagraph([10, 10], { started: true, position: 0, duration: 0 })).toBeNull();
    expect(narrationParagraph([], { started: true, position: 1, duration: 10 })).toBeNull();
  });

  it('spreads the clip over the paragraphs by their length', () => {
    const lengths = [100, 300];
    expect(narrationParagraph(lengths, { started: true, position: 0, duration: 40 })).toBe(0);
    expect(narrationParagraph(lengths, { started: true, position: 9.9, duration: 40 })).toBe(0);
    expect(narrationParagraph(lengths, { started: true, position: 10, duration: 40 })).toBe(1);
  });

  it('stays on the last paragraph at the end and past it', () => {
    expect(narrationParagraph([5, 5], { started: true, position: 10, duration: 10 })).toBe(1);
    expect(narrationParagraph([5, 5], { started: true, position: 12, duration: 10 })).toBe(1);
  });
});
