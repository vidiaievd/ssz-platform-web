// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import common from '../../../../../messages/en/Common.json';
import messages from '../../../../../messages/en/Pronunciation.json';
import { markSessionOpen } from '../open-session-mark';
import { resetSoundNames } from '../use-sound-names';
import { resetWordClips } from '../use-word-clips';
import { PronunciationSession } from './pronunciation-session';

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const SESSION = {
  attemptId: 'a1',
  resumed: false,
  expiresAt: '2099-01-01T00:00:00.000Z',
  language: 'nb',
  basis: 'chosen',
  phase: 'drill',
  doneReason: null,
  takes: 0,
  maxTakes: 10,
  takeIndex: 0,
  sounds: [{ atomId: 'nb:kj', family: 'kj', status: 'open' }],
  diagnostic: null,
  step: {
    phase: 'drill',
    atomId: 'nb:kj',
    family: 'kj',
    elementIndex: 0,
    element: { kind: 'word', word: 'kino' },
    say: 'kino',
    sentence: 'Nå sier jeg kino igjen.',
    fails: 0,
  },
};

function renderScreen(atomId?: string) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ Common: common, Pronunciation: messages }}>
      <PronunciationSession atomId={atomId} />
    </NextIntlClientProvider>,
  );
}

describe('PronunciationSession', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSoundNames();
    resetWordClips();
  });

  it('after a reload with a session left open, offers to continue it (1.8-38)', async () => {
    markSessionOpen('a1', '2099-01-01T00:00:00.000Z');
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Continue the session' })).toBeTruthy();
    expect(screen.queryByText(messages.start.hint)).toBeNull();
  });

  it('starts, shows the word in its frame with the base’s instruction, and warns about a low allowance', async () => {
    // The real parsers read the BFF's JSON, so go through them.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/sound-sessions') {
          return Response.json({
            ...SESSION,
            budget: { payer: 'learner', metered: true, remainingCredits: '3.000000', estimatedCredits: '15.000000' },
          });
        }
        return Response.json({
          session: SESSION,
          clips: [{ word: 'kino', url: 'https://x/kino.mp3', mimeType: 'audio/mpeg' }],
          instruction: { atomId: 'nb:kj', title: 'kj', howTo: 'Tongue behind the teeth', drill: null, commonError: null, ukNote: null },
        });
      }),
    );

    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));

    expect((await screen.findAllByText('kino')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Listen: kino' })).toBeTruthy();
    expect(screen.getByText('Nå sier jeg kino igjen.')).toBeTruthy();
    expect(screen.getByText('Tongue behind the teeth')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toContain('3 of about 15');
    expect(screen.getByRole('button', { name: 'Record' })).toBeTruthy();
    // The started session is remembered: a reload offers to continue it.
    expect(window.localStorage.getItem('ssz:sound-session:open')).toContain('a1');
  });

  it('beside the frame, «Word» plays the word alone of the word said now; the other side has none (plan 91, П-23, 1.8-115)', async () => {
    const pair = {
      ...SESSION,
      step: { ...SESSION.step, element: { kind: 'pair', words: ['fisken', 'fiske'], judged: [0, 1] }, say: 'fisken' },
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/sound-sessions') return Response.json({ ...pair, budget: null });
      if (url.includes('/words/fisken/reference')) {
        return Response.json({ status: 'ok', word: 'fisken', clipUrl: 'https://x/alone-fisken.wav', durationMs: 500, peaks: [1], sounds: null, tone: 1 });
      }
      if (url.includes('/words/fiske/reference')) return Response.json({ status: 'none', word: 'fiske', reason: 'tone_mismatch', tone: 2 });
      return Response.json({
        session: pair,
        clips: [
          { word: 'fisken', url: 'https://x/fisken.mp3', mimeType: 'audio/mpeg' },
          { word: 'fiske', url: 'https://x/fiske.mp3', mimeType: 'audio/mpeg' },
        ],
        instruction: null,
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const played: string[] = [];
    vi.stubGlobal(
      'Audio',
      class {
        constructor(readonly src: string) {
          played.push(src);
        }
        addEventListener() {}
        pause() {}
        play() {
          return Promise.resolve();
        }
      },
    );

    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    await userEvent.click(await screen.findByRole('button', { name: 'The word alone: fisken' }));
    expect(played).toEqual(['https://x/alone-fisken.wav']);
    expect(screen.getByRole('button', { name: 'Listen: fiske' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'The word alone: fiske' })).toBeNull();
    // Only the word said now is asked: the pair's other side is not said in this take (1.8-115).
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('/words/')).map(([u]) => u)).toEqual([
      '/api/sound-sessions/a1/words/fisken/reference',
    ]);
  });

  it('a sound said alone says so, has no frame and no «Word» beside its clip (plan 91, Ф5 / F1)', async () => {
    const alone = { ...SESSION, step: { ...SESSION.step, sentence: 'kino', framed: false } };
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/sound-sessions') return Response.json({ ...alone, budget: null });
      if (url.includes('/reference')) return Response.json({ status: 'none', word: 'kino', reason: 'not_in_lexicon', tone: null });
      return Response.json({ session: alone, clips: [{ word: 'kino', url: 'https://x/kino.wav', mimeType: 'audio/wav' }], instruction: null });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    expect((await screen.findByTestId('step-alone')).textContent).toBe(messages.step.alone);
    // «Theory» opens over the step on the tab of the step's sound (plan 91-pronunciation, Ф6 / T3).
    await userEvent.click(screen.getByRole('button', { name: common.pronunciationTheory.open }));
    expect(screen.getByTestId('theory-frame').getAttribute('src')).toMatch(/\/en\.html#konsonanter$/);
    // Closed, the learner is back on the step.
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('theory-dialog')).toBeNull();
    expect(screen.queryByTestId('step-frame')).toBeNull();
    expect(screen.getByRole('button', { name: 'Listen: kino' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'The word alone: kino' })).toBeNull();
  });

  it('a toneme pair names its words «toneme 1 / toneme 2»; a length pair asks the long word only (plan 91, Ф4 / F2)', async () => {
    const withPair = (element: unknown, say: string) => ({ ...SESSION, step: { ...SESSION.step, element, say } });
    const answer = (session: unknown) =>
      vi.fn(async (url: string) =>
        url === '/api/sound-sessions'
          ? Response.json({ ...(session as object), budget: null })
          : Response.json({ session, clips: [], instruction: null }),
      );

    vi.stubGlobal('fetch', answer(withPair({ kind: 'pair', words: ['fisken', 'fiske'], judged: [0, 1] }, 'fisken')));
    const first = renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    const tone = await screen.findByTestId('tone-pair');
    expect(tone.textContent).toBe('fiskentoneme 1fisketoneme 2');
    expect(screen.queryByTestId('short-word')).toBeNull();
    first.unmount();
    window.localStorage.clear();

    vi.stubGlobal('fetch', answer(withPair({ kind: 'pair', words: ['tak', 'takk'], judged: [0] }, 'tak')));
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    expect((await screen.findByText('Say the long word')).textContent).toBe('Say the long word');
    expect(screen.getByTestId('short-word').textContent).toContain('takk');
    expect(screen.queryByTestId('tone-pair')).toBeNull();
    expect(screen.queryByText(/Now say/)).toBeNull();
  });

  it('cuts the word of the step into syllables and offers «Slowly» — except where speed is the lesson (plan 91, Ф4 / F3b)', async () => {
    const run = async (family: string, element: unknown, say: string) => {
      const session = { ...SESSION, step: { ...SESSION.step, family, element, say } };
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url === '/api/sound-sessions') return Response.json({ ...session, budget: null });
          if (url.includes('/reference')) {
            return Response.json({
              status: 'ok',
              word: say,
              clipUrl: 'https://x/alone.wav',
              durationMs: 500,
              peaks: [1],
              sounds: [
                { symbol: 'j', startMs: 0, durationMs: 50, syllable: 0 },
                { symbol: 'ɛ', startMs: 50, durationMs: 50, syllable: 0 },
                { symbol: 'n', startMs: 100, durationMs: 50, syllable: 0 },
                { symbol: 't', startMs: 150, durationMs: 50, syllable: 1 },
                { symbol: 'ə', startMs: 200, durationMs: 50, syllable: 1 },
              ],
              tone: null,
            });
          }
          return Response.json({ session, clips: [{ word: say, url: 'https://x/c.mp3', mimeType: 'audio/mpeg' }], instruction: null });
        }),
      );
      renderScreen();
      await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
      await screen.findByRole('button', { name: `The word alone: ${say}` });
    };

    await run('kj', { kind: 'word', word: 'jente' }, 'jente');
    expect((await screen.findByTestId('step-syllables')).textContent).toBe('jen · te');
    expect(screen.getByRole('button', { name: 'Slowly: jente' })).toBeTruthy();
    cleanup();
    window.localStorage.clear();

    await run('vowel_length', { kind: 'word', word: 'jente' }, 'jente');
    expect(screen.queryByRole('button', { name: /^Slowly/ })).toBeNull();
  });

  it('once the session is done, counts the takes made, not a next one (1.8-40)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ ...SESSION, phase: 'done', doneReason: 'finished', takes: 3, takeIndex: 3, step: null, budget: null }),
      ),
    );
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    expect((await screen.findByRole('status')).textContent).toBe(messages.progress.takes.replace('{n}', '3').replace('{max}', '10'));
  });

  it('the result names sounds by their card — title and IPA — never by code (plan 91, 1.8-100)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.startsWith('/api/sound-atoms/')
          ? url.includes('nb%3Akj')
            ? Response.json({ atomId: 'nb:kj', family: 'kj', ipa: 'ç', title: 'kj sound' })
            : Response.json({ error: 'Not found' }, { status: 404 })
          : url.includes('/submit')
            ? Response.json({
                attemptId: 'a1',
                score: 100,
                doneReason: 'finished',
                sounds: [{ atomId: 'nb:kj', status: 'passed', passes: 3, fails: 0, rating: 'GOOD' }],
                diagnosticWeak: ['nb:kj', 'nb:oe'],
                flagged: [],
              })
            : Response.json({ ...SESSION, phase: 'done', doneReason: 'finished', takes: 3, takeIndex: 3, step: null, budget: null }),
      ),
    );
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    await userEvent.click(await screen.findByRole('button', { name: messages.ending.finish }));
    // A card that does not answer leaves the family, without the code's brackets.
    expect(await screen.findByText(`${messages.result.weak}: kj sound [ç], oe`)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'kj sound [ç]' })).toBeTruthy();
    expect(screen.queryByText(/\[kj\]/)).toBeNull();
  });

  it('a result with no rated sound says no percentage (every word left unmeasured)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.startsWith('/api/sound-atoms/')
          ? Response.json({ error: 'Not found' }, { status: 404 })
          : url.includes('/submit')
            ? Response.json({
                attemptId: 'a1',
                score: 0,
                doneReason: 'finished',
                sounds: [{ atomId: 'nb:tone', status: 'skipped', passes: 0, fails: 0, rating: null }],
                diagnosticWeak: [],
                flagged: [],
              })
            : Response.json({ ...SESSION, phase: 'done', doneReason: 'finished', takes: 3, takeIndex: 3, step: null, budget: null }),
      ),
    );
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    await userEvent.click(await screen.findByRole('button', { name: messages.ending.finish }));
    expect(await screen.findByText(messages.result.none)).toBeTruthy();
    expect(screen.queryByText(messages.result.score.replace('{score}', '0'))).toBeNull();
  });

  it('a sound chosen with a session open: no promise to continue; once the day is spent, continue the open one', async () => {
    markSessionOpen('a1', '2099-01-01T00:00:00.000Z');
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
      url.startsWith('/api/sound-atoms/')
        ? Response.json({ atomId: 'nb:sj', family: 'sj', ipa: 'ʃ', title: 'sj / skj sound' })
        : JSON.parse(String(init?.body)).atomId === 'nb:sj'
        ? Response.json({ error: 'Refused', code: 'SESSION_LIMIT' }, { status: 422 })
        : Response.json({ ...SESSION, resumed: true, budget: null }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderScreen('nb:sj');
    await userEvent.click(await screen.findByRole('button', { name: 'Train: sj / skj sound [ʃ]' }));
    expect((await screen.findByRole('alert')).textContent).toContain("today's sessions");
    // Asking for [sj] again would only repeat the refusal: the open session is what is left.
    expect(screen.queryByRole('button', { name: messages.refused.retry })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Continue the session' }));
    const starts = fetchMock.mock.calls.filter(([url]) => url === '/api/sound-sessions');
    expect(starts.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([{ language: 'nb', atomId: 'nb:sj' }, { language: 'nb' }]);
  });

  it('the day spent and no session open: the refusal, and no button that repeats it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'Refused', code: 'SESSION_LIMIT' }, { status: 422 })),
    );
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    expect((await screen.findByRole('alert')).textContent).toContain("today's sessions");
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says why the door was closed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'Refused', code: 'SESSION_LIMIT' }, { status: 422 })),
    );
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    expect((await screen.findByRole('alert')).textContent).toContain("today's sessions");
  });

  it('«Another session» goes straight on, and says the day is done once it is (plan 91, 1.8-102)', async () => {
    let starts = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/sound-sessions') {
        starts += 1;
        if (starts === 1) {
          return Response.json({ ...SESSION, phase: 'done', doneReason: 'finished', takes: 3, takeIndex: 3, step: null, budget: null });
        }
        if (starts === 2) return Response.json({ ...SESSION, attemptId: 'a2', budget: null });
        return Response.json({ error: 'Refused', code: 'SESSION_LIMIT' }, { status: 422 });
      }
      if (url.includes('/submit')) {
        return Response.json({ attemptId: 'a1', score: 100, doneReason: 'finished', sounds: [], diagnosticWeak: [], flagged: [] });
      }
      if (url.startsWith('/api/sound-sessions/a2/items')) {
        return Response.json({ session: { ...SESSION, attemptId: 'a2' }, clips: [], instruction: null });
      }
      if (url.startsWith('/api/sound-sessions/a2/submit')) {
        return Response.json({ attemptId: 'a2', score: 100, doneReason: 'finished', sounds: [], diagnosticWeak: [], flagged: [] });
      }
      return Response.json({ error: 'x' }, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    await userEvent.click(await screen.findByRole('button', { name: messages.ending.finish }));
    await userEvent.click(await screen.findByRole('button', { name: messages.result.again }));
    // No start screen between: the next session's step is on screen.
    expect(await screen.findByRole('button', { name: messages.record.record })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start a session' })).toBeNull();
  });

  it('the day spent: the result keeps its ratings and says so instead of the button', async () => {
    let starts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/sound-sessions') {
          starts += 1;
          return starts === 1
            ? Response.json({ ...SESSION, phase: 'done', doneReason: 'finished', takes: 3, takeIndex: 3, step: null, budget: null })
            : Response.json({ error: 'Refused', code: 'SESSION_LIMIT' }, { status: 422 });
        }
        return Response.json({ attemptId: 'a1', score: 100, doneReason: 'finished', sounds: [], diagnosticWeak: [], flagged: [] });
      }),
    );
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Start a session' }));
    await userEvent.click(await screen.findByRole('button', { name: messages.ending.finish }));
    await userEvent.click(await screen.findByRole('button', { name: messages.result.again }));
    expect((await screen.findByRole('alert')).textContent).toBe(messages.result.dayDone);
    expect(screen.getByText(messages.result.title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: messages.result.again })).toBeNull();
  });
});

