import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockRecorder, type MockRecorder } from '@/features/student/exercises/recorder';
import { parsePrecheckResult } from '@/features/student/precheck';
import { enMessages } from '@/lib/i18n/messages';

import type { SayWordInput, TrySaid } from './api';
import { PronunciationTrainer } from './pronunciation-trainer';

const PROMPTS = [{ id: 'p1', text: 'Takk for maten. Vi bor i Oslo.' }];
const WORDS = {
  language: 'nb',
  words: [
    { itemId: 'p1', word: 'takk', weak: true },
    { itemId: 'p1', word: 'oslo', weak: false },
  ],
};
const REFERENCES: Record<string, unknown> = {
  takk: {
    status: 'ok',
    word: 'takk',
    clipUrl: 'https://media.test/takk.wav',
    durationMs: 600,
    peaks: [0.2, 1, 0.5],
    sounds: [{ symbol: 't', startMs: 100, durationMs: 60 }],
    tone: null,
  },
  oslo: { status: 'none', word: 'oslo', reason: 'tone_mismatch', tone: 2 },
};

/** A stand-in `<audio>`: records what it was told and starts at once. */
function fakeAudio() {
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
  return el;
}

function heard(word: string, accuracy: number): TrySaid {
  const result = parsePrecheckResult({
    ai: { status: 'ok' },
    feedback: {
      summary: '',
      items: [],
      words: [
        {
          text: word,
          accuracy,
          startMs: 400,
          endMs: 900,
          phonemes: [{ symbol: 'ɑ', accuracy: 30, startMs: 460, durationMs: 120 }],
        },
      ],
    },
  });
  return {
    answer: { kind: 'heard', result: result! },
    peaks: [0.1, 0.5, 0.9, 0.3],
    durationMs: 1600,
  };
}

let audio: ReturnType<typeof fakeAudio>;
let port: MockRecorder;

beforeEach(() => {
  audio = fakeAudio();
  port = createMockRecorder();
  port.nextTakeSeconds(1.6);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/trainer')) return Response.json(WORDS);
      const word = /\/words\/([^/]+)\/reference/.exec(url)?.[1];
      if (word !== undefined) return Response.json(REFERENCES[decodeURIComponent(word)]);
      return new Response(null, { status: 404 });
    }),
  );
  URL.createObjectURL = vi.fn(() => 'blob:try');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function mount(sayWord = vi.fn(async (_: SayWordInput) => heard('takk', 80)), onClose = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <PronunciationTrainer
        exerciseId="ex-1"
        attemptId="att-1"
        prompts={PROMPTS}
        createPort={() => port}
        onClose={onClose}
        sayWord={sayWord}
        player={{
          createAudio: () => audio as unknown as HTMLAudioElement,
          frame: () => 1,
          cancelFrame: () => {},
        }}
      />
    </NextIntlClientProvider>,
  );
  return { sayWord, onClose };
}

describe('PronunciationTrainer (platform plan 95, web step 12)', () => {
  it('opens on the weak word, written as the passage writes it, and plays its reference', async () => {
    mount();
    expect(await screen.findByTestId('trainer-word')).toHaveTextContent('Takk');
    expect(screen.getByText('Needs work')).toBeInTheDocument();
    expect(screen.getByText('Word 1 of 2')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Listen' }));
    expect(audio.src).toBe('https://media.test/takk.wav');
    expect(audio.playbackRate).toBe(1);
    expect(audio.play).toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(
      '/api/exercises/ex-1/attempts/att-1/trainer/words/takk/reference?itemId=p1',
    );
  });

  it('plays the reference slower when asked (Q9)', async () => {
    mount();
    await userEvent.click(await screen.findByRole('switch', { name: 'Slower (0.75×)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Listen' }));
    expect(audio.playbackRate).toBe(0.75);
  });

  it('says why a word has no reference and still lets it be said (Q4)', async () => {
    mount();
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Next word' }));
    expect(await screen.findByText(/gets its tone wrong/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Listen' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Say it' })).toBeInTheDocument();
    expect(screen.getByTestId('trainer-word')).toHaveTextContent('Oslo');
  });

  it('records a try, sends the word, and draws both waves on one grid with its score', async () => {
    const { sayWord } = mount();
    await screen.findByRole('button', { name: 'Listen' });

    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    expect(port.calls.start).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));

    await screen.findByText('Heard: 80 of 100');
    expect(sayWord).toHaveBeenCalledWith(
      expect.objectContaining({
        exerciseId: 'ex-1',
        attemptId: 'att-1',
        itemId: 'p1',
        word: 'Takk',
      }),
    );
    expect(screen.getByTestId('wave-reference')).toBeInTheDocument();
    expect(screen.getByTestId('wave-try')).toBeInTheDocument();
    // The weak sound of the try is named on its wave.
    expect(screen.getByText('ɑ')).toBeInTheDocument();

    // The try plays only over the word, cut with the reference's margins.
    await userEvent.click(screen.getByTestId('wave-try'));
    expect(audio.src).toBe('blob:try');
    expect(audio.currentTime).toBeCloseTo(0.3);
  });

  it('says the word was not found and does not claim it reads well (step 13a)', async () => {
    const empty = parsePrecheckResult({
      ai: { status: 'ok' },
      feedback: { summary: '', items: [], words: [] },
    });
    mount(
      vi.fn(
        async () =>
          ({
            answer: { kind: 'heard', result: empty! },
            peaks: [0.1, 0.4],
            durationMs: 4100,
          }) as TrySaid,
      ),
    );
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByText(/wasn.t found in the recording/)).toBeInTheDocument();
    expect(screen.queryByText(/it reads well/)).toBeNull();
    expect(screen.getByTestId('wave-try')).toBeInTheDocument();
  });

  it('marks a word weak when this visit’s try heard it unclear', async () => {
    mount(vi.fn(async () => heard('oslo', 40)));
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Next word' }));
    await screen.findByText(/gets its tone wrong/);
    expect(screen.queryByText('Needs work')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('Needs work')).toBeInTheDocument();
  });

  it('takes «Say it» away once the work can no longer be checked', async () => {
    mount(
      vi.fn(
        async () =>
          ({ answer: { kind: 'line', line: 'closed' }, peaks: null, durationMs: null }) as TrySaid,
      ),
    );
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('Checking is not available for this work.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Say it' })).toBeNull();
    // The try is still drawn from the recorder's own envelope.
    expect(screen.getByTestId('wave-try')).toBeInTheDocument();
  });

  it('takes «Say it» away from a word whose tries for today are spent (plan 91, 1.8-47)', async () => {
    const sayWord = vi.fn(
      async () =>
        ({ answer: { kind: 'line', line: 'tryLimit' }, peaks: null, durationMs: null }) as TrySaid,
    );
    mount(sayWord);
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('tried this word enough for today');
    expect(screen.queryByRole('button', { name: 'Say it' })).toBeNull();
    expect(sayWord).toHaveBeenCalledTimes(1);

    // The next word can still be said.
    await userEvent.click(screen.getByRole('button', { name: 'Next word' }));
    expect(await screen.findByRole('button', { name: 'Say it' })).toBeInTheDocument();
  });

  describe('stops by itself (step 13a)', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    /** Lets the screen run `ms` with the microphone at `level`. */
    async function hear(level: number, ms: number) {
      port.hear(level);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    }

    async function sayWithFakeTime(sayWord: ReturnType<typeof vi.fn>) {
      vi.useFakeTimers({
        toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'],
      });
      mount(sayWord as never);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      fireEvent.click(screen.getByRole('button', { name: 'Say it' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(port.calls.start).toBe(1);
    }

    it('sends the try once the word is said and the room is quiet again', async () => {
      const sayWord = vi.fn(async (_: SayWordInput) => heard('takk', 80));
      await sayWithFakeTime(sayWord);
      await hear(0.1, 450);
      await hear(0.8, 500);
      expect(port.calls.stop).toBe(0);
      await hear(0.1, 1_000);
      expect(port.calls.stop).toBe(1);
      expect(sayWord).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Heard: 80 of 100')).toBeInTheDocument();
    });

    it('throws a try with no voice away unsent, and says nothing was heard', async () => {
      const sayWord = vi.fn(async (_: SayWordInput) => heard('takk', 80));
      await sayWithFakeTime(sayWord);
      await hear(0.1, 7_500);
      expect(port.calls.cancel).toBe(1);
      expect(port.calls.stop).toBe(0);
      expect(sayWord).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent('Nothing was heard');
      expect(screen.getByRole('button', { name: 'Say it' })).toBeInTheDocument();
    });
  });

  it('says nothing was heard when the server found no voice in the try', async () => {
    mount(
      vi.fn(
        async () =>
          ({
            answer: { kind: 'line', line: 'silent' },
            peaks: [0.1, 0.2],
            durationMs: 3000,
          }) as TrySaid,
      ),
    );
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was heard');
  });

  it('says so when the microphone is blocked and sends nothing', async () => {
    port.openWith('denied');
    const { sayWord } = mount();
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Say it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('microphone is blocked');
    expect(sayWord).not.toHaveBeenCalled();
  });

  it('closes by its button, and lets go of the microphone', async () => {
    const { onClose } = mount();
    await screen.findByRole('button', { name: 'Listen' });
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('offers a retry when the words cannot be loaded', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn');
    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    await waitFor(() => expect(screen.getByTestId('trainer-word')).toHaveTextContent('Takk'));
  });
});
