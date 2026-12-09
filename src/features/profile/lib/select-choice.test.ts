import { describe, expect, it, vi } from 'vitest';

import { ignoreEmptyChoice } from './select-choice';

describe('ignoreEmptyChoice', () => {
  it("drops the '' a form reset makes Radix report", () => {
    const onChange = vi.fn();
    ignoreEmptyChoice(onChange)('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('passes a real choice on', () => {
    const onChange = vi.fn();
    ignoreEmptyChoice(onChange)('Europe/Oslo');
    expect(onChange).toHaveBeenCalledWith('Europe/Oslo');
  });
});
