// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import type { FeedbackWord } from '@/features/student/precheck';

import exerciseRunner from '../../../../../messages/en/ExerciseRunner.json';
import messages from '../../../../../messages/en/Pronunciation.json';
import type { WordReference } from '../use-word-clips';
import { TakeComparison } from './take-comparison';

const reference: WordReference = {
  status: 'ok',
  word: 'kyss',
  clipUrl: 'https://media/kyss.wav',
  durationMs: 600,
  peaks: [0.1, 0.8, 0.4],
  sounds: [
    { symbol: 'ç', startMs: 100, durationMs: 120 },
    { symbol: 'y', startMs: 220, durationMs: 150 },
  ],
  tone: null,
};

const words = [
  { text: 'Nå', passageIndex: 0, accuracy: 90, startMs: 100, endMs: 300, phonemes: [] },
  {
    text: 'kyss',
    passageIndex: 3,
    accuracy: 50,
    startMs: 1200,
    endMs: 1700,
    phonemes: [
      { symbol: 'ç', accuracy: 30, startMs: 1200, durationMs: 150 },
      { symbol: 'y', accuracy: 90, startMs: 1350, durationMs: 200 },
    ],
  },
] as unknown as FeedbackWord[];

function setup(
  envelope: { stepMs: number; levels: number[] } | null = null,
  ref: WordReference | null = reference,
) {
  const el = {
    src: '',
    currentTime: 0,
    playbackRate: 1,
    defaultPlaybackRate: 1,
    ended: false,
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn(),
  };
  const played: string[] = [];
  el.play.mockImplementation(() => {
    played.push(`${el.src}@${el.currentTime}`);
    return Promise.resolve();
  });
  const frames: Array<() => void> = [];
  render(
    <NextIntlClientProvider
      locale="en"
      messages={{ Pronunciation: messages, ExerciseRunner: exerciseRunner }}
    >
      <TakeComparison
        recording={{
          url: 'blob:take',
          totalMs: 2400,
          peaks: new Array(24).fill(0.5),
          word: 'kyss',
        }}
        reference={ref}
        words={words}
        envelope={envelope}
        playerDeps={{
          createAudio: () => el as unknown as HTMLAudioElement,
          frame: (cb) => frames.push(cb),
          cancelFrame: () => {},
        }}
      />
    </NextIntlClientProvider>,
  );
  return { el, played, nextFrame: () => act(() => frames.shift()?.()) };
}

describe('TakeComparison (plan 91, П-24)', () => {
  it('without a word alone, the hint promises a sound in the take only', () => {
    setup(null, null);
    expect(screen.getByText(messages.compare.hintSoundsMine)).toBeTruthy();
  });

  it('draws the word alone over the take, and plays a sound in the word alone, then in the take', async () => {
    const { el, played, nextFrame } = setup();
    expect(screen.getByTestId('wave-reference')).toBeTruthy();
    expect(screen.getByTestId('wave-try')).toBeTruthy();
    expect(screen.getByText(messages.compare.hintSounds)).toBeTruthy();

    // The take's «ç», cut from 1100 ms: at 100 ms on its wave.
    await act(async () => {
      fireEvent.click(screen.getByTestId('sound-try-100'));
      await Promise.resolve();
    });
    expect(played).toEqual(['https://media/kyss.wav@0.04']);

    // The reference's stretch ends (100 + 120 + 60 ms): the take's follows.
    el.currentTime = 0.3;
    await act(async () => {
      nextFrame();
      await Promise.resolve();
    });
    expect(played).toEqual(['https://media/kyss.wav@0.04', 'blob:take@1.14']);
  });

  it('draws the take from the verdict envelope when there is one, finer than media peaks (1.8-107)', () => {
    const bars = () => screen.getByTestId('wave-try').querySelectorAll('rect[opacity="0.85"]').length;
    setup();
    // 24 peaks over 2.4 s: the word's ~0.8 s is a handful of bars.
    const coarse = bars();
    expect(coarse).toBeLessThan(10);
    document.body.innerHTML = '';
    setup({ stepMs: 20, levels: new Array(120).fill(0.5) });
    // The same span in 20 ms frames: five times as many.
    expect(bars()).toBeGreaterThanOrEqual(coarse * 4);
  });
});
