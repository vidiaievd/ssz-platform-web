import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/media', () => ({ uploadRecording: vi.fn() }));

import { uploadRecording } from '@/features/media';

import {
  parseTrainerReference,
  parseTrainerWords,
  sayWord,
  type SayWordInput,
  parseTimedSounds,
} from './api';

const INPUT: SayWordInput = {
  exerciseId: 'ex-1',
  attemptId: 'att-1',
  itemId: 'p1',
  word: 'Takk',
  capture: {
    blob: new Blob(['x']),
    mimeType: 'audio/webm;codecs=opus',
    seconds: 1.2,
    envelope: [],
  },
  explanationLanguage: 'ru',
};

describe('parsers', () => {
  it('keeps readable words and drops the rest', () => {
    expect(
      parseTrainerWords({
        language: 'nb',
        words: [{ itemId: 'p1', word: 'takk', weak: true }, { word: '' }],
      }),
    ).toEqual({ language: 'nb', words: [{ itemId: 'p1', word: 'takk', weak: true }] });
    expect(parseTrainerWords({ words: [] })).toBeNull();
  });

  it('reads a reference, and drops all its sounds when one is unreadable', () => {
    const ok = {
      status: 'ok',
      word: 'takk',
      clipUrl: 'u',
      durationMs: 500,
      peaks: [1, 'x'],
      tone: 3,
    };
    expect(
      parseTrainerReference({ ...ok, sounds: [{ symbol: 't', startMs: 0, durationMs: 50 }] }),
    ).toEqual({
      ...ok,
      peaks: [1],
      sounds: [{ symbol: 't', startMs: 0, durationMs: 50 }],
      tone: null,
    });
    expect(parseTrainerReference({ ...ok, sounds: [{ symbol: 't' }] })).toMatchObject({
      sounds: null,
    });
    expect(parseTrainerReference({ ...ok, durationMs: 0 })).toBeNull();
    expect(
      parseTrainerReference({ status: 'none', word: 'oslo', reason: 'tone_mismatch', tone: 2 }),
    ).toEqual({
      status: 'none',
      word: 'oslo',
      reason: 'tone_mismatch',
      tone: 2,
    });
  });
});

describe('sayWord', () => {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  let assetAnswers: unknown[];
  let checkStatus: number;

  beforeEach(() => {
    calls.length = 0;
    assetAnswers = [
      { status: 'PROCESSING' },
      { status: 'READY', peaks: [0.5, 1], durationMs: 1400 },
    ];
    checkStatus = 200;
    vi.mocked(uploadRecording).mockResolvedValue({ assetId: 'a1' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push({ url, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
        if (url === '/api/media/assets/a1' && method === 'GET')
          return Response.json(assetAnswers.shift());
        if (url.endsWith('/sentence-checks')) {
          return checkStatus === 200
            ? Response.json({ status: 'refused', reason: 'attempt_limit' })
            : new Response(null, { status: checkStatus });
        }
        return new Response(null, { status: 204 });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('waits for the processed take, hears the word, keeps the waveform and deletes the take', async () => {
    const wait = vi.fn(async () => {});
    const said = await sayWord(INPUT, wait);

    expect(wait).toHaveBeenCalledTimes(1);
    expect(said).toEqual({
      answer: { kind: 'line', line: 'tryLimit' },
      peaks: [0.5, 1],
      durationMs: 1400,
    });
    expect(calls.find((c) => c.url.endsWith('/sentence-checks'))?.body).toEqual({
      itemId: 'p1',
      sentence: 'Takk',
      recordingAssetId: 'a1',
      explanationLanguage: 'ru',
    });
    expect(calls.at(-1)).toEqual({ url: '/api/media/assets/a1', method: 'DELETE' });
  });

  it('answers «closed» on 403 / 409, and still deletes the take', async () => {
    checkStatus = 409;
    const said = await sayWord(INPUT, async () => {});
    expect(said.answer).toEqual({ kind: 'line', line: 'closed' });
    expect(calls.at(-1)?.method).toBe('DELETE');
  });

  it('fails quietly when the upload fails, with nothing to delete', async () => {
    vi.mocked(uploadRecording).mockRejectedValueOnce(new Error('net'));
    const said = await sayWord(INPUT, async () => {});
    expect(said.answer).toEqual({ kind: 'line', line: 'failed' });
    expect(calls).toEqual([]);
  });
});

describe('parseTimedSounds (plan 91, Ф4 / F3b)', () => {
  it('keeps the syllable and the card of a sound, and takes a clip kept before them as it is', () => {
    expect(
      parseTimedSounds([
        { symbol: 'ç', startMs: 0, durationMs: 80, syllable: 0, atomRef: 'nb:kj' },
        { symbol: 'ɛ', startMs: 80, durationMs: 60 },
      ]),
    ).toEqual([
      { symbol: 'ç', startMs: 0, durationMs: 80, syllable: 0, atomRef: 'nb:kj' },
      { symbol: 'ɛ', startMs: 80, durationMs: 60 },
    ]);
    expect(parseTimedSounds([{ symbol: 'ç', startMs: 0, durationMs: 80, syllable: -1 }])).toEqual([
      { symbol: 'ç', startMs: 0, durationMs: 80 },
    ]);
  });
});
