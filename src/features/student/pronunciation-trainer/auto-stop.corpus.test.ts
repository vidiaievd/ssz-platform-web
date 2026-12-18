import { describe, expect, it } from 'vitest';

import corpus from './__fixtures__/background-takes.json';
import {
  AUTO_STOP_POLL_MS,
  createAutoStop,
  createBackgroundEar,
  FRAME_TIMING,
  WORD_TIMING,
} from './auto-stop';

/*
 * The auto-stop on the Ф8 corpus (plan 91, pronunciation phase 8): 432 takes of a synthesised learner
 * (carrier frames, words alone; three voices; at 1.5 s, at once, and after muttering between takes)
 * over music, a song, TV speech in four languages, a café, noise and dishes, the background 25, 18 and
 * 12 dB under the voice. Readings are the browser meter's (RMS of 43 ms every 90 ms), emulated on the
 * mix — one character per reading, char code 135 + dBFS. Made by
 * `docs/plan/91-pronunciation-drafts/research/f8/harness/product.mts --fixture`.
 */

interface Row {
  id: string;
  kind: 'frame' | 'word';
  voiceTo: number | null;
  outcome: 'ok' | 'late';
  pre: string;
  take: string;
}

const rows = (corpus as { rows: Row[] }).rows;
const decode = (s: string) => Array.from(s, (c) => c.charCodeAt(0) - 135);

function outcomeOf(row: Row) {
  const timing = row.kind === 'frame' ? FRAME_TIMING : WORD_TIMING;
  const ear = createBackgroundEar();
  const pre = decode(row.pre);
  pre.forEach((db, i) => ear.hear(db, (i + 1) * AUTO_STOP_POLL_MS));
  const auto = createAutoStop(timing, ear.heard(pre.length * AUTO_STOP_POLL_MS));
  const take = decode(row.take);
  let verdict: 'stop' | 'silent' = 'stop';
  let atMs = take.length * AUTO_STOP_POLL_MS;
  for (let i = 0; i < take.length; i++) {
    const v = auto.feed(take[i]!, (i + 1) * AUTO_STOP_POLL_MS);
    if (v !== 'go') {
      verdict = v;
      atMs = (i + 1) * AUTO_STOP_POLL_MS;
      break;
    }
  }
  if (row.voiceTo === null) return verdict === 'silent' ? 'ok' : 'sent';
  if (verdict === 'silent') return 'missed';
  if (atMs < row.voiceTo - 100) return 'cut';
  if (atMs > row.voiceTo + timing.silenceAfterSpeechMs + 1000) return 'late';
  return 'ok';
}

describe('createAutoStop on voice against a background (plan 91, pronunciation phase 8)', () => {
  it('has the whole corpus', () => {
    expect(rows).toHaveLength(432);
  });

  it('never sends a take of background alone, never loses or cuts the voice', () => {
    const wrong = rows
      .map((row) => ({ id: row.id, outcome: outcomeOf(row) }))
      .filter((r) => r.outcome === 'sent' || r.outcome === 'missed' || r.outcome === 'cut');
    expect(wrong).toEqual([]);
  });

  it('stops in time after the voice, except where dishes clatter after it', () => {
    const late = rows.filter((row) => outcomeOf(row) === 'late').map((row) => row.id);
    expect(late).toEqual(rows.filter((row) => row.outcome === 'late').map((row) => row.id));
    expect(late.every((id) => id.startsWith('kitchen@'))).toBe(true);
    expect(late.length).toBeLessThanOrEqual(3);
  });
});
