import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

// Stub the learning barrel — its transitive imports pull in next/navigation,
// which isn't resolvable in the unit test environment.
vi.mock('@/features/learning', () => ({
  ErrorState: ({ onRetry }: { onRetry?: () => void }) => (
    <button type="button" onClick={onRetry}>
      Try again
    </button>
  ),
  LearningSkeleton: () => <div>loading</div>,
}));

// Whether the learner may rehearse with a model is read elsewhere; the solver only needs the answer.
const precheck = vi.hoisted(() => ({ available: false }));
vi.mock('@/features/student/precheck/use-precheck-availability', () => ({
  usePrecheckAvailability: () => precheck.available,
}));

import { ShortAnswerSolver } from './short-answer-solver';

/** The set as the server projects it: prompts and passages, no elements, no model. */
const PROJECTION = {
  instruction: 'Svar med egne ord, én til tre setninger.',
  questions: [
    {
      id: 'sa1',
      kind: 'reading',
      prompt: 'Hvor lenge har Bartek jobbet i det samme firmaet?',
      passage: 'Bartek har jobbet som elektriker i det samme firmaet i tre år.',
    },
    { id: 'sa2', kind: 'reading', prompt: 'Hva vil Bartek gjerne ha i den nye jobben?' },
  ],
  settings: {
    passRule: 'all',
    passN: 2,
    minWords: 3,
    showBreakdown: true,
    showModel: 'onClose',
    aiStage: false,
    aiGrammar: true,
    teacherReview: 'flagged',
    progress: true,
  },
};

const STARTED = {
  attemptId: 'att-1',
  templateCode: 'short_answer',
  targetLanguage: 'no',
  difficultyLevel: 'B1',
  checkMode: 'PRACTICE',
  exerciseContent: PROJECTION,
  expectedAnswers: null,
  answerSchema: {},
  checkSettings: {},
};

const answered = (questionId: string, verdict: 'pass' | 'partial' | 'fail') => ({
  attemptId: 'att-1',
  answered: questionId === 'sa1' ? 1 : 2,
  total: 2,
  result: {
    questionId,
    verdict,
    covered: verdict === 'pass' ? 1 : 0,
    total: 1,
    tooShort: false,
    hits: [{ id: 'e1', label: 'Tidsrommet: tre år', required: true, hit: verdict === 'pass' }],
    why: 'Svaret står i den første setningen.',
    ...(verdict === 'pass' ? {} : { model: 'Han har jobbet der i tre år.' }),
  },
  routedForReview: verdict !== 'pass',
});

const ROUTED = {
  attemptId: 'att-1',
  correct: false,
  score: null,
  requiresReview: true,
  feedback: { summary: 'Your answer has been submitted for review.' },
};

interface ApiOptions {
  content?: unknown;
  startFails?: boolean;
  /** Each hand-in in order; the last one repeats. */
  answers?: unknown[];
  answerStatus?: number;
  submit?: unknown;
  submitFails?: boolean;
  attemptStatus?: unknown;
  /** What the engine says is already handed in on the attempt it hands back. */
  answeredQuestions?: Array<{ questionId: string; text: string; verdict: string }>;
  /** What `GET .../attempts` (no id) answers for the previous, already-closed attempt. */
  last?: unknown;
  /** What it answers once this screen has handed the set in, when that differs. */
  lastAfterSubmit?: unknown;
  /** What `GET .../ai-review` answers; 404 without one. */
  aiReview?: unknown;
  /** What `GET .../attempts/<id>/key` answers (plan 91, 1a.4). */
  key?: unknown;
}

function mockApi(options: ApiOptions = {}) {
  const answers = options.answers ?? [answered('sa1', 'pass'), answered('sa2', 'partial')];
  let handed = 0;
  let closed = false;

  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });

    if (path.endsWith('/answers')) {
      const status = options.answerStatus ?? 200;
      if (status !== 200) return json({ error: 'nope' }, status);
      const body = answers[Math.min(handed, answers.length - 1)];
      handed += 1;
      return json(body);
    }

    if (path.endsWith('/key')) {
      return json(
        options.key ?? {
          status: 'IN_PROGRESS',
          templateCode: 'short_answer',
          key: null,
          selfRating: null,
          selfRatedAt: null,
        },
      );
    }
    if (path.endsWith('/ai-review')) {
      return options.aiReview === undefined
        ? json({ code: 'NO_AI_REVIEW' }, 404)
        : json(options.aiReview);
    }

    if (init?.method === undefined) {
      if (/\/attempts\/[^/]+$/.test(path)) {
        return json(options.attemptStatus ?? { status: 'IN_PROGRESS' });
      }
      if (closed && options.lastAfterSubmit !== undefined) return json(options.lastAfterSubmit);
      return json(options.last ?? { attempt: null });
    }

    if (path.endsWith('/submit')) {
      if (options.submitFails) return json({ error: 'nope' }, 502);
      closed = true;
      return json(options.submit ?? ROUTED);
    }

    if (options.startFails) return json({ error: 'nope' }, 502);
    return json({
      ...STARTED,
      ...(options.content === undefined ? {} : { exerciseContent: options.content }),
      ...(options.answeredQuestions === undefined
        ? {}
        : { answeredQuestions: options.answeredQuestions }),
    });
  });
}

function renderSolver(
  fetchMock: ReturnType<typeof mockApi>,
  onChecked?: (ok: boolean | null) => void,
) {
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <ShortAnswerSolver
          exerciseId="ex-1"
          language="no"
          {...(onChecked === undefined ? {} : { onChecked })}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

async function handIn(text: string) {
  await userEvent.type(screen.getByRole('textbox'), text);
  await userEvent.click(screen.getByRole('button', { name: /hand in answer/i }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  precheck.available = false;
});

describe('ShortAnswerSolver', () => {
  // Plan 91, 1.8-62: a set has no key to read before hand-in, so with the author's AI off
  // «Check» had nothing to do and answered «write something first» to a written answer.
  it('draws «Check» only when the author switched AI on', async () => {
    precheck.available = true;
    const { unmount } = renderSolver(mockApi());
    await screen.findByRole('textbox');
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    unmount();

    renderSolver(
      mockApi({ content: { ...PROJECTION, settings: { ...PROJECTION.settings, aiStage: true } } }),
    );
    await screen.findByRole('textbox');
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('opens an attempt and shows the first question', async () => {
    renderSolver(mockApi());

    expect(
      await screen.findByRole('heading', { name: /Hvor lenge har Bartek jobbet/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('hands one question in and shows the verdict the server sent', async () => {
    const fetchMock = mockApi();
    renderSolver(fetchMock);
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');

    const card = await screen.findByRole('status');
    expect(card).toHaveTextContent('Passed');
    expect(card).toHaveTextContent('Tidsrommet: tre år');

    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/answers'));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      questionId: 'sa1',
      text: 'Han har jobbet der i tre år.',
    });
  });

  it('moves on to the next question with the field cleared and no way back', async () => {
    renderSolver(mockApi());
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /next question/i }));

    expect(screen.getByRole('heading', { name: /Hva vil Bartek gjerne ha/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('closes the attempt with every answer at once, and reports a routed set as unjudged', async () => {
    const onChecked = vi.fn();
    const fetchMock = mockApi();
    renderSolver(fetchMock, onChecked);
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /next question/i }));
    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    await waitFor(() => expect(onChecked).toHaveBeenCalledWith(null));

    const submit = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/submit'));
    expect(JSON.parse(String(submit?.[1]?.body)).submittedAnswer).toEqual({
      answers: [
        { questionId: 'sa1', text: 'Han har jobbet der i tre år.' },
        { questionId: 'sa2', text: 'Mer ansvar.' },
      ],
    });
    expect(screen.getByRole('status')).toHaveTextContent('1 passed · 1 partly · 0 not passed');
  });

  // Plan 79, step 2.1c: self-study with no AI review closes the attempt as NO_REVIEWER.
  it('asks the rating of a set closed earlier with nobody to check it, above the fresh one', async () => {
    const api = mockApi({
      last: {
        attempt: {
          id: 'att-old',
          exerciseId: 'ex-1',
          templateCode: 'short_answer',
          status: 'NO_REVIEWER',
          selfRating: null,
          submittedAnswer: { answers: [] },
        },
      },
      key: {
        status: 'NO_REVIEWER',
        templateCode: 'short_answer',
        key: null,
        selfRating: null,
        selfRatedAt: null,
      },
    });
    renderSolver(api);

    expect(await screen.findByRole('button', { name: 'I managed' })).toBeInTheDocument();
    expect(api.mock.calls.some(([u]) => String(u).endsWith('/attempts/att-old/key'))).toBe(true);
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('with nobody to check the set: the model answers and the self-rating', async () => {
    renderSolver(
      mockApi({
        submit: { ...ROUTED, reviewer: 'none' },
        key: {
          status: 'NO_REVIEWER',
          templateCode: 'short_answer',
          key: {
            templateCode: 'short_answer',
            questions: [{ id: 'sa1', prompt: 'Hvor lenge?', model: 'I tre år.', why: '' }],
          },
          selfRating: null,
          selfRatedAt: null,
        },
      }),
    );
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /next question/i }));
    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Nobody reviews these answers'),
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('Your teacher');
    expect(await screen.findByText('I tre år.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'With difficulty' })).toBeInTheDocument();
  });

  it('says the AI is reading the set, then shows its verdict under its label (plan 79, 2.3c2)', async () => {
    renderSolver(
      mockApi({
        submit: { ...ROUTED, reviewer: 'ai' },
        attemptStatus: { status: 'RETURNED' },
        lastAfterSubmit: {
          attempt: {
            id: 'att-1',
            exerciseId: 'ex-1',
            templateCode: 'short_answer',
            status: 'RETURNED',
            checkMode: 'PRACTICE',
            score: 50,
            passed: false,
            answersRevealed: false,
            submittedAnswer: {
              answers: [
                { questionId: 'sa1', text: 'Han har jobbet der i tre år.' },
                { questionId: 'sa2', text: 'Mer ansvar.' },
              ],
            },
            validationDetails: null,
            submittedAt: '2026-10-24T10:00:00.000Z',
            scoredAt: null,
            reviewComment: 'Svar mer utfyllende på spørsmål 2.',
            reviewDecisions: [
              { itemId: 'sa1', approved: true },
              { itemId: 'sa2', approved: false },
            ],
            reviewedAt: '2026-10-24T10:00:05.000Z',
            reviewedBy: 'ai',
            schoolId: null,
          },
        },
        aiReview: {
          outcome: 'returned',
          items: [],
          summary: 'Svar mer utfyllende på spørsmål 2.',
          marks: null,
          reviewedAt: '2026-10-24T10:00:05.000Z',
          disputedAt: null,
        },
      }),
    );
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /next question/i }));
    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    await waitFor(() =>
      expect(screen.getAllByRole('status')[0]).toHaveTextContent('The AI is reading your answers.'),
    );
    expect(
      await screen.findByText('Sent back by the AI', {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Checked by AI, not a teacher')).toBeInTheDocument();
    expect(screen.getAllByText('Svar mer utfyllende på spørsmål 2.')).toHaveLength(1);
    expect(screen.getByText('This one was not counted.')).toBeInTheDocument();
  });

  it('skips a question, comes back to it, and answers it', async () => {
    const fetchMock = mockApi();
    renderSolver(fetchMock);
    await screen.findByRole('textbox');

    await userEvent.click(screen.getByRole('button', { name: /^skip$/i }));
    expect(screen.getByRole('heading', { name: /Hva vil Bartek gjerne ha/ })).toBeInTheDocument();

    await handIn('Mer ansvar.');
    // Nothing left to reach and one skipped: back to it first, sending as the way past.
    await userEvent.click(await screen.findByRole('button', { name: /back to skipped \(1\)/i }));
    expect(
      screen.getByRole('heading', { name: /Hvor lenge har Bartek jobbet/ }),
    ).toBeInTheDocument();

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/submit'))).toBe(true),
    );
    const submit = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/submit'));
    expect(JSON.parse(String(submit?.[1]?.body)).submittedAnswer).toEqual({
      answers: [
        { questionId: 'sa2', text: 'Mer ansvar.' },
        { questionId: 'sa1', text: 'Han har jobbet der i tre år.' },
      ],
    });
  });

  it('asks before sending a set with a question left unanswered, then sends without it', async () => {
    const fetchMock = mockApi();
    renderSolver(fetchMock);
    await screen.findByRole('textbox');

    await userEvent.click(screen.getByRole('button', { name: /^skip$/i }));
    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    // Not sent yet: the gap is named first.
    expect(screen.getByRole('alertdialog')).toHaveTextContent('1 question has no answer');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/submit'))).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/submit'))).toBe(true),
    );
    const submit = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/submit'));
    expect(JSON.parse(String(submit?.[1]?.body)).submittedAnswer).toEqual({
      answers: [{ questionId: 'sa2', text: 'Mer ansvar.' }],
    });
    expect(await screen.findByText('No answer: 1')).toBeInTheDocument();
  });

  // Plan 51 §8 Q6: a reload continues the set instead of replaying it.
  it('resumes at the first unanswered question, carrying what is already in', async () => {
    const onChecked = vi.fn();
    const fetchMock = mockApi({
      answeredQuestions: [
        { questionId: 'sa1', text: 'Han har jobbet der i tre år.', verdict: 'pass' },
      ],
    });
    renderSolver(fetchMock, onChecked);

    // The first question is closed and is not offered again.
    expect(
      await screen.findByRole('heading', { name: /Hva vil Bartek gjerne ha/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();

    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    await waitFor(() => expect(onChecked).toHaveBeenCalledWith(null));

    // The answer handed in before the reload is in the aggregate — leaving it out would
    // hand in a set missing the question the student already answered.
    const submit = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/submit'));
    expect(JSON.parse(String(submit?.[1]?.body)).submittedAnswer).toEqual({
      answers: [
        { questionId: 'sa1', text: 'Han har jobbet der i tre år.' },
        { questionId: 'sa2', text: 'Mer ansvar.' },
      ],
    });
    // The tally counts the resumed verdict, not only the one earned in this sitting.
    expect(screen.getByRole('status')).toHaveTextContent('2 passed · 0 partly · 0 not passed');
  });

  it('closes a resumed set that has every answer in and was never handed in', async () => {
    const onChecked = vi.fn();
    const fetchMock = mockApi({
      answeredQuestions: [
        { questionId: 'sa1', text: 'Han har jobbet der i tre år.', verdict: 'pass' },
        { questionId: 'sa2', text: 'Mer ansvar.', verdict: 'partial' },
      ],
    });
    renderSolver(fetchMock, onChecked);

    await waitFor(() => expect(onChecked).toHaveBeenCalledWith(null));
    // Closed once, not once per render.
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/submit'))).toHaveLength(1);
    expect(await screen.findByRole('status')).toHaveTextContent(
      '1 passed · 1 partly · 0 not passed',
    );
  });

  it('ignores a resumed answer to a question the set no longer holds', async () => {
    const fetchMock = mockApi({
      answeredQuestions: [{ questionId: 'gone', text: 'noe', verdict: 'pass' }],
    });
    renderSolver(fetchMock);

    // The set starts from the top rather than from a question that cannot be found.
    expect(
      await screen.findByRole('heading', { name: /Hvor lenge har Bartek jobbet/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('refuses to run at all when the set arrives with its answer key attached', async () => {
    renderSolver(
      mockApi({
        content: {
          ...PROJECTION,
          questions: [
            {
              ...PROJECTION.questions[0],
              elements: [{ id: 'e1', label: 'Tre år', anchors: ['tre år'], required: true }],
            },
          ],
        },
      }),
    );

    // An engine older than plan 51 phase 2. Stripping the key here would hide that it
    // was ever sent; the runner refuses and the deployment stays visible.
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('offers a retry when the attempt cannot be opened', async () => {
    renderSolver(mockApi({ startFails: true }));

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('tells a refused hand-in from a failed one', async () => {
    renderSolver(mockApi({ answerStatus: 422 }));
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');

    expect(await screen.findByText(/already been handed in/i)).toBeInTheDocument();
    // Still on the question, and still able to try — nothing was recorded.
    expect(screen.getByRole('button', { name: /hand in answer/i })).toBeInTheDocument();
  });

  it('says the set could not be confirmed when the close is lost', async () => {
    const onChecked = vi.fn();
    renderSolver(mockApi({ submitFails: true }), onChecked);
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /next question/i }));
    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    expect(await screen.findByText(/could not confirm/i)).toBeInTheDocument();
    expect(onChecked).not.toHaveBeenCalled();
  });

  it('accepts a lost response when the engine says the set is already in', async () => {
    const onChecked = vi.fn();
    renderSolver(
      mockApi({ submitFails: true, attemptStatus: { status: 'ROUTED_FOR_REVIEW' } }),
      onChecked,
    );
    await screen.findByRole('textbox');

    await handIn('Han har jobbet der i tre år.');
    await userEvent.click(await screen.findByRole('button', { name: /next question/i }));
    await handIn('Mer ansvar.');
    await userEvent.click(await screen.findByRole('button', { name: /send for checking/i }));

    await waitFor(() => expect(onChecked).toHaveBeenCalledWith(null));
    expect(screen.queryByText(/could not confirm/i)).not.toBeInTheDocument();
  });

  /**
   * The recap of a previously closed attempt (plan 47 §4.1). `useStartAttempt` always
   * hands back a fresh or resumed *live* attempt — never the one a teacher already
   * closed — so this reads the last-attempt lookup separately and shows it in place of
   * the writing form until the learner asks to redo it.
   */
  describe('the recap of a previous verdict', () => {
    const LAST_ATTEMPT = {
      attempt: {
        id: 'att-0',
        exerciseId: 'ex-1',
        templateCode: 'short_answer',
        status: 'SCORED',
        checkMode: 'PRACTICE',
        score: 50,
        passed: null,
        answersRevealed: false,
        submittedAnswer: {
          answers: [
            { questionId: 'sa1', text: 'Tre år.' },
            { questionId: 'sa2', text: 'Mer ansvar.' },
          ],
        },
        validationDetails: null,
        submittedAt: '2026-08-12T10:00:00.000Z',
        scoredAt: '2026-08-14T12:00:00.000Z',
        reviewedAt: '2026-08-14T12:00:00.000Z',
        reviewComment: 'Bra jobbet, men se på setning to.',
        reviewDecisions: [
          { itemId: 'sa2', approved: false, comment: 'For kort til å telle som svar.' },
        ],
      },
    };

    it("shows the teacher's verdict and the words about the question it belongs to", async () => {
      renderSolver(mockApi({ last: LAST_ATTEMPT }));

      expect(await screen.findByText('Your teacher has marked this')).toBeInTheDocument();
      expect(screen.getByText('50 out of 100 for this attempt.')).toBeInTheDocument();
      expect(screen.getByText('Bra jobbet, men se på setning to.')).toBeInTheDocument();
      // The teacher's word about one question sits with that question, not the other.
      expect(screen.getByText('Hva vil Bartek gjerne ha i den nye jobben?')).toBeInTheDocument();
      expect(screen.getByText('Mer ansvar.')).toBeInTheDocument();
      expect(screen.getByText('not counted')).toBeInTheDocument();
      expect(screen.getByText('For kort til å telle som svar.')).toBeInTheDocument();
      // Only the question a teacher decided on is listed — the first was never routed.
      expect(
        screen.queryByText('Hvor lenge har Bartek jobbet i det samme firmaet?'),
      ).not.toBeInTheDocument();
      // No writing form while the recap is up.
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('says a question was not counted without inventing a reason for it', async () => {
      renderSolver(
        mockApi({
          last: {
            attempt: {
              ...LAST_ATTEMPT.attempt,
              reviewComment: null,
              reviewDecisions: [{ itemId: 'sa2', approved: false }],
            },
          },
        }),
      );

      expect(await screen.findByText('This one was not counted.')).toBeInTheDocument();
    });

    it('says when the work was sent back rather than marked', async () => {
      renderSolver(
        mockApi({
          last: {
            attempt: {
              ...LAST_ATTEMPT.attempt,
              status: 'RETURNED',
              reviewComment: 'Prøv igjen med setning to.',
              reviewDecisions: [],
            },
          },
        }),
      );

      expect(await screen.findByText('Your teacher sent this back')).toBeInTheDocument();
      expect(screen.getByText('Prøv igjen med setning to.')).toBeInTheDocument();
      expect(screen.queryByText(/out of 100/)).not.toBeInTheDocument();
    });

    it('lets the learner start over, and does not bring the old verdict back', async () => {
      renderSolver(mockApi({ last: LAST_ATTEMPT }));

      await screen.findByText('Your teacher has marked this');
      await userEvent.click(screen.getByRole('button', { name: 'Do it again' }));

      // The fresh attempt this screen already started takes over — the writing form,
      // not the recap that was just dismissed.
      expect(
        await screen.findByRole('heading', { name: /Hvor lenge har Bartek jobbet/ }),
      ).toBeInTheDocument();
      expect(screen.queryByText('Your teacher has marked this')).not.toBeInTheDocument();
    });
  });
});
