/**
 * A predicted review interval split into the unit and count the `Srs.rating.intervalIn`
 * message words in the interface language.
 *
 * The server sends a ready `label` too, but it is English only ("2 days"); the rounding
 * here follows learning-service's `FsrsScheduler.formatInterval`, so the two never
 * disagree on the number.
 */
export type IntervalUnit = 'lessDay' | 'day' | 'week' | 'month' | 'year';

export function intervalUnit(days: number): { unit: IntervalUnit; count: number } {
  if (days < 1) return { unit: 'lessDay', count: 0 };
  if (days < 14) return { unit: 'day', count: days };
  if (days < 60) return { unit: 'week', count: Math.round(days / 7) };
  if (days < 365) return { unit: 'month', count: Math.round(days / 30) };
  return { unit: 'year', count: Math.round(days / 365) };
}
