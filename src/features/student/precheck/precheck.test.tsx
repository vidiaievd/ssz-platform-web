import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

import { PrecheckButton, PrecheckResultPanel } from './precheck-control';
import { usePrecheckRun } from './use-precheck-run';

const OK = {
  attemptId: 'att-1',
  templateCode: 'writing_task',
  selfCheck: null,
  ai: { status: 'ok' },
  feedback: {
    summary: 'Two small slips.',
    items: [
      {
        kind: 'grammar',
        original: 'har gå',
        suggestion: 'har gått',
        explanation: 'After «har» the verb takes the participle.',
        severity: 'major',
      },
    ],
    words: [],
  },
  reading: null,
  remaining: { exercise: 2, learnerChecksApprox: 7 },
};

function Harness({ draft, ownPlan }: { draft: unknown; ownPlan?: boolean }) {
  const run = usePrecheckRun('ex-1', 'att-1', ownPlan);
  return (
    <>
      <PrecheckButton run={run} draft={draft} />
      <PrecheckResultPanel run={run} {...(ownPlan === undefined ? {} : { ownPlan })} />
    </>
  );
}

const mount = (draft: unknown = { text: 'Jeg har gå.' }, ownPlan?: boolean) =>
  render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <Harness draft={draft} {...(ownPlan === undefined ? {} : { ownPlan })} />
    </NextIntlClientProvider>,
  );

const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe('«Check» before hand-in', () => {
  it('sends the draft to the attempt and draws the model’s remarks under the label that says whose they are', async () => {
    const fetchMock = reply(200, OK);
    vi.stubGlobal('fetch', fetchMock);
    mount();

    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(await screen.findByText('Two small slips.')).toBeInTheDocument();
    expect(screen.getByText(/har gå\s+→\s+har gått/)).toBeInTheDocument();
    expect(screen.getByText(/nothing is graded/i)).toBeInTheDocument();
    expect(screen.getByText('2 checks left')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/exercises/ex-1/attempts/att-1/check',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ draftAnswer: { text: 'Jeg har gå.' } }),
      }),
    );
  });

  // Plan 91, finding 1.8-15: a 25-second check showed only a spinning icon.
  it('links a sound remark to the sound’s card in a new tab, and a rule remark to nothing', async () => {
    vi.stubGlobal(
      'fetch',
      reply(200, {
        ...OK,
        feedback: {
          summary: '',
          items: [
            {
              kind: 'pronunciation',
              original: 'uskrevne',
              explanation: 'Keep the tongue in the middle.',
              severity: 'major',
              atomRef: { atomType: 'sound', atomId: 'nb:uu', title: 'Norwegian u' },
            },
            OK.feedback.items[0],
          ],
          words: [],
        },
      }),
    );
    mount();

    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    const link = await screen.findByRole('link', { name: 'How to make this sound' });
    expect(link).toHaveAttribute('href', '/en/student/pronunciation/sound/nb%3Auu');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('says the model is reading while the check runs, and stops saying it when it is back', async () => {
    let answer: (r: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            answer = resolve;
          }),
      ),
    );
    mount();

    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText(/about half a minute/)).toBeInTheDocument();

    answer(new Response(JSON.stringify(OK), { status: 200 }));
    expect(await screen.findByText('Two small slips.')).toBeInTheDocument();
    expect(screen.queryByText(/about half a minute/)).not.toBeInTheDocument();
  });

  it('has nothing to check while the draft is empty', () => {
    vi.stubGlobal('fetch', reply(200, OK));
    mount(null);

    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('says why when the limit is spent, and the button stays off', async () => {
    vi.stubGlobal(
      'fetch',
      reply(200, {
        ...OK,
        ai: { status: 'refused', reason: 'exercise_limit' },
        feedback: null,
        remaining: { exercise: 0, learnerChecksApprox: 5 },
      }),
    );
    mount();

    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(await screen.findByText(/used all the checks for this exercise/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('puts the button away when the school or the plan says no', async () => {
    vi.stubGlobal('fetch', reply(403, { error: 'Check not available' }));
    mount();

    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Check' })).toBeNull());
  });

  it('leaves the button for another try when the request merely fails', async () => {
    vi.stubGlobal('fetch', reply(502, { error: 'Could not check the work' }));
    mount();

    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(await screen.findByText(/Couldn't check just now/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
  });

  describe('worth revisiting (plan 85, step 8)', () => {
    const withRules = {
      ...OK,
      courseId: 'course-1',
      feedback: {
        summary: 'Two small slips.',
        words: [],
        items: ['queued', 'reached'].map((id) => ({
          kind: 'grammar',
          explanation: 'x',
          severity: 'minor',
          atomRef: {
            atomType: 'grammar_rule_atom',
            atomId: id,
            status: id === 'queued' ? 'in_queue' : 'covered',
            ruleTitle: `Rule ${id}`,
            title: 'Point',
          },
        })),
      },
    };

    it('says a queued rule was marked and offers «Add» for a reached one only', async () => {
      vi.stubGlobal('fetch', reply(200, withRules));
      mount();
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));

      expect(await screen.findByText('Worth revisiting')).toBeInTheDocument();
      expect(screen.getByText('Rule queued')).toBeInTheDocument();
      expect(screen.getByText('Marked for review')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Add to review' })).toHaveLength(1);
    });

    it('encodes a catalogue key in the address of «Add» (platform plan 101)', async () => {
      const [, reached] = withRules.feedback.items;
      const keyed = {
        ...withRules,
        feedback: {
          ...withRules.feedback,
          items: [{ ...reached!, atomRef: { ...reached!.atomRef, atomId: 'nb:passive.s-form' } }],
        },
      };
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(keyed), { status: 200 }))
        .mockResolvedValueOnce(new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      mount();
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Add to review' }));

      expect(await screen.findByText('Added to review')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenLastCalledWith(
        '/api/srs/atoms/nb%3Apassive.s-form/add',
        expect.anything(),
      );
    });

    it('adds the reached rule with the attempt’s course and confirms it', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(withRules), { status: 200 }))
        .mockResolvedValueOnce(new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      mount();
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Add to review' }));

      expect(await screen.findByText('Added to review')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenLastCalledWith(
        '/api/srs/atoms/reached/add',
        expect.objectContaining({ body: JSON.stringify({ courseId: 'course-1' }) }),
      );
      expect(screen.queryByRole('button', { name: 'Add to review' })).toBeNull();
    });

    it('drops the offer when the server does not count the rule as reached', async () => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(new Response(JSON.stringify(withRules), { status: 200 }))
          .mockResolvedValueOnce(new Response('{}', { status: 422 })),
      );
      mount();
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Add to review' }));

      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Add to review' })).toBeNull(),
      );
    });
  });
});

describe('a month of checks spent (plan 91, phase 1a, point 7)', () => {
  afterEach(() => window.localStorage.clear());

  const SPENT = {
    ...OK,
    ai: { status: 'refused', reason: 'learner_limit' },
    feedback: null,
    remaining: { exercise: 2, learnerChecksApprox: 0 },
  };

  it('is told once, at the refusal — the next exercise draws no button', async () => {
    vi.stubGlobal('fetch', reply(200, SPENT));
    const first = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(
      await screen.findByText("You have used this month's checks. They come back next month."),
    ).toBeInTheDocument();
    first.unmount();

    mount();
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
  });

  it('a mark from an earlier month does not hide the button', () => {
    window.localStorage.setItem('ssz:precheck:spent-month', '2000-01');
    mount();
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });
});

// Plan 91, 1.8-25: a learner without a school was told the school's checks were spent and to
// send the work to a teacher — when it was their own plan's credits, and there is no teacher.
describe('the pool spent', () => {
  afterEach(() => window.localStorage.clear());

  const EMPTY = { ...OK, ai: { status: 'refused', reason: 'pool_empty' }, feedback: null };

  it('on one’s own plan names the plan, not a school or a teacher', async () => {
    vi.stubGlobal('fetch', reply(200, EMPTY));
    mount(undefined, true);
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(
      await screen.findByText(
        "Your plan's AI checks have run out for this period. You can still finish the work.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/teacher|school/i)).toBeNull();
  });

  it('at a school still names the school’s checks', async () => {
    vi.stubGlobal('fetch', reply(200, EMPTY));
    mount();
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText(/Your school's checks have run out/)).toBeInTheDocument();
  });
});

// Plan 96, step 5 (OQ-116 → A): the own plan's spent credits are told once, and the button stays
// away until the plan's period ends — not until the UTC month turns.
describe('the own plan spent until its period ends', () => {
  afterEach(() => window.localStorage.clear());

  const future = new Date(Date.now() + 10 * 24 * 3600_000).toISOString();
  const EMPTY = {
    ...OK,
    ai: { status: 'refused', reason: 'pool_empty', periodEnd: future },
    feedback: null,
    remaining: null,
  };

  it('is told once — the next exercise draws no button until the period ends', async () => {
    vi.stubGlobal('fetch', reply(200, EMPTY));
    const first = mount(undefined, true);
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText(/Your plan's AI checks have run out/)).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('ssz:precheck:spent-month')!)).toEqual({
      until: future,
    });
    first.unmount();

    mount(undefined, true);
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
  });

  it('brings the button back once the period has ended', () => {
    window.localStorage.setItem(
      'ssz:precheck:spent-month',
      JSON.stringify({ until: new Date(Date.now() - 1000).toISOString() }),
    );
    mount(undefined, true);
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('a school’s spent pool leaves no mark: the school may refill it any day', async () => {
    vi.stubGlobal('fetch', reply(200, EMPTY));
    const first = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText(/Your school's checks have run out/)).toBeInTheDocument();
    expect(window.localStorage.getItem('ssz:precheck:spent-month')).toBeNull();
    first.unmount();

    mount();
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('without a known period end, the own plan is marked to the end of the UTC month', async () => {
    vi.stubGlobal(
      'fetch',
      reply(200, { ...EMPTY, ai: { status: 'refused', reason: 'pool_empty' } }),
    );
    mount(undefined, true);
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByText(/Your plan's AI checks have run out/);
    expect(window.localStorage.getItem('ssz:precheck:spent-month')).toBe(
      new Date().toISOString().slice(0, 7),
    );
  });
});
