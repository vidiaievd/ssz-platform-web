import { describe, expect, it } from 'vitest';

import { intervalUnit } from './interval-unit';

describe('intervalUnit', () => {
  it.each([
    [0, 'lessDay', 0],
    [1, 'day', 1],
    [13, 'day', 13],
    [14, 'week', 2],
    [59, 'week', 8],
    [60, 'month', 2],
    [364, 'month', 12],
    [365, 'year', 1],
  ])('%i days → %s %i', (days, unit, count) => {
    expect(intervalUnit(days)).toEqual({ unit, count });
  });
});
