import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EntitlementsProvider, type Entitlements } from '@/features/entitlements';
import { enMessages } from '@/lib/i18n/messages';

import { WorkOutcome } from './work-outcome';

const FREE: Entitlements = {
  account: { type: 'user', externalId: 'u1' },
  subscription: null,
  features: {},
  validUntil: '2099-01-01T00:00:00.000Z',
  version: 1,
};
const PAID: Entitlements = { ...FREE, subscription: { status: 'active', periodEnd: null } };

const WRITING_KEY = {
  templateCode: 'writing_task',
  model: 'Hei Kari! Takk for sist.',
  points: [{ id: 'p1', text: 'Greet Kari', required: true }],
  rubric: [
    { id: 'c1', name: 'Content', desc: '', weight: 1, levels: ['None', 'Some', 'Most', 'All'] },
  ],
};

function attempt(over: Record<string, unknown> = {}) {
  return {
    status: 'NO_REVIEWER',
    templateCode: 'writing_task',
    key: WRITING_KEY,
    selfRating: null,
    selfRatedAt: null,
    ...over,
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function mount(entitlements: Entitlements | null = FREE, attemptId = 'att-1', showKey = true) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <EntitlementsProvider entitlements={entitlements}>
        <WorkOutcome exerciseId="ex-1" attemptId={attemptId} revision="unread" showKey={showKey} />
      </EntitlementsProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('the end of free-form work nobody reviews', () => {
  it('shows the author’s answer and the rubric, and sends the learner’s rating', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/self-rating')) {
        expect(JSON.parse(String(init?.body))).toEqual({ rating: 'HARD' });
        return json(200, { attemptId: 'att-1', rating: 'HARD', ratedAt: '2026-11-29T12:00:00Z' });
      }
      return json(200, attempt());
    });
    vi.stubGlobal('fetch', fetchMock);
    mount();

    expect(await screen.findByText('Hei Kari! Takk for sist.')).toBeTruthy();
    expect(screen.getByText('How the work is judged')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'With difficulty' }));

    expect(await screen.findByText('Your rating: With difficulty.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I managed' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/exercises/ex-1/attempts/att-1/self-rating',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('a rating given before is shown, not asked again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt({ selfRating: 'GOOD' }))),
    );
    mount();
    expect(await screen.findByText('Your rating: I managed.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'With difficulty' })).toBeNull();
  });

  it('a rating another tab gave is taken as the answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/self-rating')
          ? json(409, { code: 'ALREADY_RATED', rating: 'AGAIN', ratedAt: '2026-11-29T12:00:00Z' })
          : json(200, attempt()),
      ),
    );
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'I managed' }));
    expect(await screen.findByText("Your rating: I didn't manage.")).toBeTruthy();
  });

  it('without a key the learner still rates, with no answer to compare', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt({ key: null }))),
    );
    mount();
    expect(await screen.findByText('How did it go?')).toBeTruthy();
    expect(screen.queryByText("The author's answer")).toBeNull();
  });

  it('a key the screen keeps hidden is not offered to compare with (plan 91, 1.8-20)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt())),
    );
    mount(FREE, 'att-1', false);
    expect(await screen.findByText('How did it go?')).toBeTruthy();
    expect(screen.queryByText("Compare your answer with the author's. How did it go?")).toBeNull();
  });

  it('after a verdict: the key without the rubric and without the rating', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt({ status: 'SCORED' }))),
    );
    mount();
    expect(await screen.findByText('Hei Kari! Takk for sist.')).toBeTruthy();
    expect(screen.queryByText('How the work is judged')).toBeNull();
    expect(screen.queryByRole('button', { name: 'I managed' })).toBeNull();
    expect(screen.queryByText('More AI checks come with the Plus plan.')).toBeNull();
  });
});

describe('the quiet line about Plus', () => {
  it('a free learner reads it on the first card of the session and can close it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt())),
    );
    mount(FREE);
    expect(await screen.findByText('More AI checks come with the Plus plan.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() =>
      expect(screen.queryByText('More AI checks come with the Plus plan.')).toBeNull(),
    );
    expect(window.localStorage.getItem('ssz:plus-hint:closed-at')).not.toBeNull();
  });

  it('the second card of the session goes without it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt())),
    );
    const first = mount(FREE, 'att-1');
    expect(await screen.findByText('More AI checks come with the Plus plan.')).toBeTruthy();
    first.unmount();

    mount(FREE, 'att-2');
    expect(await screen.findByText('Hei Kari! Takk for sist.')).toBeTruthy();
    expect(screen.queryByText('More AI checks come with the Plus plan.')).toBeNull();
  });

  it('a paying learner never reads it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt())),
    );
    mount(PAID);
    expect(await screen.findByText('Hei Kari! Takk for sist.')).toBeTruthy();
    expect(screen.queryByText('More AI checks come with the Plus plan.')).toBeNull();
  });
});

describe('a model’s advisory review (plan 91, 1.8-91)', () => {
  const READY = {
    status: 'ready',
    suggestedRating: 'HARD',
    comment: 'A good letter; the past tense slips twice.',
    remarks: [
      {
        itemId: 'text',
        sentenceIndex: 0,
        aspect: 'grammar',
        fragment: 'har gå',
        comment: 'After «har» the verb takes the past participle.',
        suggestion: 'har gått',
      },
    ],
    marks: [
      { criterionId: 'c1', criterionName: 'Content', mark: 2, reason: 'The closing is missing.' },
    ],
  };

  it('ready: the review, AI’s label, and its suggestion highlighted among the three buttons', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, attempt({ advisory: READY }))),
    );
    mount(PAID);

    expect(await screen.findByText('A good letter; the past tense slips twice.')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'AI review' })).toBeTruthy();
    expect(screen.getByText('har gått')).toBeTruthy();
    expect(screen.getByText('The closing is missing.')).toBeTruthy();
    expect(screen.getByText('Checked by AI — confirm the rating')).toBeTruthy();

    const suggested = screen.getByRole('button', { name: /With difficulty.*suggested by AI/ });
    expect(suggested.getAttribute('data-suggested')).toBe('true');
    // Nothing is chosen for the learner: every button is there and none is marked pressed.
    expect(
      screen.getByRole('button', { name: 'I managed' }).getAttribute('data-suggested'),
    ).toBeNull();
    expect(screen.getByRole('button', { name: "I didn't manage" })).toBeTruthy();
  });

  it('a rating other than the suggestion says what AI suggested', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/self-rating')
        ? json(200, { attemptId: 'att-1', rating: 'GOOD', ratedAt: '2026-12-06T12:00:00Z' })
        : json(200, attempt({ advisory: READY })),
    );
    vi.stubGlobal('fetch', fetchMock);
    mount(PAID);

    await userEvent.click(await screen.findByRole('button', { name: 'I managed' }));
    expect(await screen.findByText(/AI suggested “With difficulty”\./)).toBeTruthy();
  });

  it('pending: «AI is reading», the learner may rate meanwhile, and the review lands on its own', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let reads = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          reads += 1;
          return json(
            200,
            attempt({
              advisory:
                reads === 1
                  ? {
                      status: 'pending',
                      suggestedRating: null,
                      comment: null,
                      remarks: [],
                      marks: null,
                    }
                  : READY,
            }),
          );
        }),
      );
      mount(PAID);

      expect(await screen.findByText(/AI is reading your work/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'With difficulty' })).toBeTruthy();

      await vi.advanceTimersByTimeAsync(3_000);
      expect(await screen.findByText('A good letter; the past tense slips twice.')).toBeTruthy();
      expect(reads).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('unavailable: one line, then the plain rating', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(
          200,
          attempt({
            advisory: {
              status: 'unavailable',
              suggestedRating: null,
              comment: null,
              remarks: [],
              marks: null,
            },
          }),
        ),
      ),
    );
    mount(FREE);

    expect(
      await screen.findByText('The AI review did not come — rate the work yourself.'),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'AI review' })).toBeNull();
    expect(screen.getByText("Compare your answer with the author's. How did it go?")).toBeTruthy();
    // The advisory key is a paid one: no line about Plus beside its review.
    expect(screen.queryByText(/Plus/)).toBeNull();
  });
});
