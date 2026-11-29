import { describe, expect, it } from 'vitest';

import {
  type AutoStopVerdict,
  createAutoStop,
  MAX_TAKE_MS,
  NO_SPEECH_MS,
  SILENCE_AFTER_SPEECH_MS,
} from './auto-stop';

const STEP = 90;

/** Feeds `segments` of a level at the screen's pace; the first verdict that is not `go`. */
function play(segments: Array<{ ms: number; level: number }>) {
  const auto = createAutoStop();
  let at = 0;
  for (const { ms, level } of segments) {
    const end = at + ms;
    for (; at < end; at += STEP) {
      const verdict: AutoStopVerdict = auto.feed(level, at);
      if (verdict !== 'go') return { verdict, atMs: at };
    }
  }
  return { verdict: 'go' as const, atMs: at };
}

describe('createAutoStop (plan 95, step 13a)', () => {
  it('stops after the word once it has been quiet for a while', () => {
    const r = play([
      { ms: 600, level: 0.1 },
      { ms: 500, level: 0.7 },
      { ms: 3_000, level: 0.1 },
    ]);
    expect(r.verdict).toBe('stop');
    expect(r.atMs).toBeGreaterThanOrEqual(1_100 + SILENCE_AFTER_SPEECH_MS - STEP);
    expect(r.atMs).toBeLessThan(1_100 + SILENCE_AFTER_SPEECH_MS + 2 * STEP);
  });

  it('does not stop on the pause inside a word', () => {
    const r = play([
      { ms: 400, level: 0.1 },
      { ms: 300, level: 0.7 },
      { ms: 200, level: 0.1 },
      { ms: 200, level: 0.6 },
      { ms: 400, level: 0.1 },
    ]);
    expect(r.verdict).toBe('go');
  });

  it('gives up on a take with no voice', () => {
    const r = play([{ ms: NO_SPEECH_MS + 500, level: 0.1 }]);
    expect(r.verdict).toBe('silent');
    expect(r.atMs).toBeGreaterThanOrEqual(NO_SPEECH_MS);
  });

  it('takes steady noise for noise and a knock for no voice', () => {
    expect(play([{ ms: NO_SPEECH_MS + 500, level: 0.45 }]).verdict).toBe('silent');
    expect(
      play([
        { ms: 1_000, level: 0.1 },
        { ms: 90, level: 0.9 },
        { ms: NO_SPEECH_MS, level: 0.1 },
      ]).verdict,
    ).toBe('silent');
  });

  it('never calls a take silent when the meter never moved (no analyser), and still ends it', () => {
    expect(play([{ ms: NO_SPEECH_MS + 500, level: 0 }]).verdict).toBe('go');
    expect(play([{ ms: MAX_TAKE_MS + 200, level: 0 }]).verdict).toBe('stop');
  });

  it('stops a take that never goes quiet', () => {
    const r = play([
      { ms: 300, level: 0.1 },
      { ms: MAX_TAKE_MS, level: 0.8 },
    ]);
    expect(r.verdict).toBe('stop');
  });
});
