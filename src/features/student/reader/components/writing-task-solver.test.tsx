import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

// Whether the learner's school lets them rehearse with a model is read from the route and
// three endpoints; the solver only needs the answer.
const precheck = vi.hoisted(() => ({ available: false }));
vi.mock('@/features/student/precheck/use-precheck-availability', () => ({
  usePrecheckAvailability: () => precheck.available,
}));
// Whether the course is read through a school comes from the learner's enrolments (П-9).
const school = vi.hoisted(() => ({ learner: true }));
vi.mock('@/features/student/exercises/api/use-school-learner', () => ({
  useSchoolLearner: () => school.learner,
}));

import { WritingTaskSolver } from './writing-task-solver';

/** What the engine answers a rehearsal: remarks, and what the limits leave. */
const CHECKED = {
  attemptId: 'att-1',
  templateCode: 'writing_task',
  selfCheck: null,
  ai: { status: 'ok' },
  feedback: {
    summary: 'Clear, with one slip.',
    items: [
      {
        kind: 'spelling',
        original: 'kommunen',
        suggestion: null,
        explanation: 'Check the double m.',
        severity: 'minor',
      },
    ],
    words: [],
  },
  reading: null,
  remaining: { exercise: 2, learnerChecksApprox: null },
};

/** The task as the server projects it — no keywords, no model answer. */
const PROJECTION = {
  mode: 'letter',
  instruction: 'Skriv et brev til kommunen.',
  prompt: 'Svømmehallen skal stenge.',
  letter: { recipient: 'Oslo kommune', register: 'formal' },
  points: [{ id: 'p1', text: 'Presenter deg selv', required: true }],
  phrases: [],
  rubricMax: 15,
  settings: {
    minWords: 5,
    maxWords: 0,
    timer: 0,
    blockPaste: false,
    autosave: true,
    showWordCount: true,
    showPlan: true,
    showPhrases: false,
    showRubric: 'afterGraded',
    showModel: 'afterGraded',
    passScore: 8,
    revision: 'return',
  },
};

const STARTED = {
  attemptId: 'att-1',
  templateCode: 'writing_task',
  targetLanguage: 'nb',
  difficultyLevel: 'B1',
  checkMode: 'GRADED',
  exerciseContent: PROJECTION,
  expectedAnswers: null,
  answerSchema: {},
  checkSettings: {},
};

/** A written text is never auto-judged: routed, always. */
const ROUTED = {
  attemptId: 'att-1',
  correct: false,
  score: null,
  requiresReview: true,
  feedback: { summary: 'Your answer has been submitted for review.' },
};

function attemptRecord(over: Record<string, unknown> = {}) {
  return {
    attempt: {
      id: 'att-0',
      exerciseId: 'ex-1',
      templateCode: 'writing_task',
      status: 'ROUTED_FOR_REVIEW',
      checkMode: 'GRADED',
      score: null,
      passed: null,
      answersRevealed: false,
      submittedAnswer: { text: 'Levert tekst fra i går', ticked: [] },
      validationDetails: null,
      submittedAt: '2026-08-21T10:00:00.000Z',
      scoredAt: null,
      reviewComment: null,
      ...over,
    },
  };
}

function mockApi(
  responses: {
    started?: unknown;
    startFails?: boolean;
    submit?: unknown;
    submitFails?: boolean;
    last?: unknown;
    draft?: unknown;
    draftPutFails?: boolean;
    attemptStatus?: unknown;
    /** What `GET .../ai-review` answers; 404 without one. */
    aiReview?: unknown;
    /** The last attempt once something was handed in, when it differs from `last`. */
    lastAfterSubmit?: unknown;
    /** What `GET .../attempts/<id>/key` answers (plan 91, 1a.4). */
    key?: unknown;
  } = {},
) {
  let handedIn = false;
  const calls: Array<{ path: string; method: string; body: unknown }> = [];

  const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url);
    const method = init?.method ?? 'GET';
    calls.push({
      path,
      method,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });

    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });

    if (path.endsWith('/draft')) {
      if (method === 'PUT') {
        return responses.draftPutFails
          ? json({ error: 'nope' }, 502)
          : json({ savedAt: '2026-08-22T09:00:00.000Z' });
      }
      return json(responses.draft ?? { draftAnswer: null, draftSavedAt: null });
    }
    if (path.endsWith('/ai-review')) {
      return responses.aiReview === undefined
        ? json({ code: 'NO_AI_REVIEW' }, 404)
        : json(responses.aiReview);
    }
    if (path.endsWith('/key')) {
      return json(
        responses.key ?? {
          status: 'IN_PROGRESS',
          templateCode: 'writing_task',
          key: null,
          selfRating: null,
          selfRatedAt: null,
        },
      );
    }
    if (path.endsWith('/self-rating')) {
      return json({ attemptId: 'att-1', rating: 'GOOD', ratedAt: '2026-11-29T12:00:00.000Z' });
    }
    if (path.endsWith('/check')) return json(CHECKED);
    if (path.endsWith('/submit')) {
      handedIn = !responses.submitFails;
      return responses.submitFails
        ? json({ error: 'nope' }, 502)
        : json(responses.submit ?? ROUTED);
    }
    if (method === 'GET') {
      // `GET .../attempts/<id>` is the 47.0.B status check; `GET .../attempts` is the
      // last-finished-attempt lookup.
      if (/\/attempts\/[^/]+$/.test(path)) {
        return json(responses.attemptStatus ?? { status: 'IN_PROGRESS' });
      }
      if (handedIn && responses.lastAfterSubmit !== undefined) {
        return json(responses.lastAfterSubmit);
      }
      return json(responses.last ?? { attempt: null });
    }
    if (responses.startFails) return json({ error: 'nope' }, 502);
    return json(responses.started ?? STARTED);
  });

  return { fetchMock, calls };
}

function renderSolver(
  fetchMock: ReturnType<typeof mockApi>['fetchMock'],
  onChecked?: (ok: boolean | null) => void,
) {
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <WritingTaskSolver
          exerciseId="ex-1"
          language="nb"
          {...(onChecked === undefined ? {} : { onChecked })}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const field = () => screen.getByRole('textbox', { name: 'Your text' });
const write = (text: string) => fireEvent.change(field(), { target: { value: text } });

afterEach(() => {
  precheck.available = false;
  school.learner = true;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('WritingTaskSolver', () => {
  it('opens the attempt and shows the task', async () => {
    const { fetchMock } = mockApi();
    renderSolver(fetchMock);

    expect(await screen.findByText('Svømmehallen skal stenge.')).toBeInTheDocument();
    expect(screen.getByText(/Oslo kommune/)).toBeInTheDocument();
  });

  it('refuses a task that arrived with its answer key still attached', async () => {
    // Not a broken payload — it would render perfectly. It is an engine that did not
    // project, which also means the model answer is in the page.
    const { fetchMock } = mockApi({
      started: {
        ...STARTED,
        exerciseContent: {
          ...PROJECTION,
          model: 'Hei, jeg heter Anna…',
          points: [{ id: 'p1', text: 'Presenter deg selv', required: true, keywords: ['heter'] }],
        },
      },
    });
    renderSolver(fetchMock);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('offers a retry when the attempt cannot be opened', async () => {
    const { fetchMock } = mockApi({ startFails: true });
    renderSolver(fetchMock);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps the hand-in locked until the text is long enough, and says how much is left', async () => {
    const { fetchMock } = mockApi();
    renderSolver(fetchMock);
    await screen.findByRole('textbox', { name: 'Your text' });

    // П-9: no dimmed button while the hand-in cannot be made — only the note of what is left.
    expect(screen.queryByRole('button', { name: 'Hand in for review' })).toBeNull();

    write('ett to tre');
    expect(screen.getByText('At least 5 words required — 2 to go')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hand in for review' })).toBeNull();

    write('ett to tre fire fem');
    expect(screen.getByRole('button', { name: 'Hand in for review' })).toBeEnabled();
    expect(screen.getByText('Every submission is read by a teacher')).toBeInTheDocument();
  });

  it('says «Done» and promises no teacher to a learner without a school (П-9)', async () => {
    school.learner = false;
    const { fetchMock } = mockApi();
    renderSolver(fetchMock);
    await screen.findByRole('textbox', { name: 'Your text' });
    write('ett to tre fire fem');
    expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Hand in for review' })).toBeNull();
    expect(screen.queryByText('Every submission is read by a teacher')).toBeNull();
  });

  it('hands the text in and waits for a person, reporting no verdict of its own', async () => {
    const { fetchMock, calls } = mockApi();
    const onChecked = vi.fn();
    renderSolver(fetchMock, onChecked);
    await screen.findByRole('textbox', { name: 'Your text' });

    write('ett to tre fire fem');
    await userEvent.click(screen.getByRole('button', { name: 'Hand in for review' }));

    expect(await screen.findByText('Handed in.')).toBeInTheDocument();
    // The text becomes a quote; there is nothing left to edit.
    expect(screen.queryByRole('textbox', { name: 'Your text' })).not.toBeInTheDocument();
    // `null`, never true or false: nothing here judged the writing.
    expect(onChecked).toHaveBeenCalledWith(null);

    const submitted = calls.find((c) => c.path.endsWith('/submit'));
    expect(submitted?.body).toMatchObject({
      submittedAnswer: { text: 'ett to tre fire fem', ticked: [] },
    });
  });

  it('autosaves the text once the typing stops, not once per keystroke', async () => {
    vi.useFakeTimers();
    const { fetchMock, calls } = mockApi();
    renderSolver(fetchMock);
    await vi.waitFor(() => expect(screen.getByRole('textbox', { name: 'Your text' })).toBeTruthy());

    write('Hei');
    write('Hei Kari');
    write('Hei Kari, jeg skriver');
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1500);

    const saves = calls.filter((c) => c.method === 'PUT' && c.path.endsWith('/draft'));
    expect(saves).toHaveLength(1);
    expect(saves[0]?.body).toMatchObject({
      draftAnswer: { text: 'Hei Kari, jeg skriver', ticked: [] },
    });
  });

  it('says the draft is saved only once the server has taken it', async () => {
    vi.useFakeTimers();
    const { fetchMock } = mockApi();
    renderSolver(fetchMock);
    await vi.waitFor(() => expect(screen.getByRole('textbox', { name: 'Your text' })).toBeTruthy());

    write('Hei Kari');
    expect(screen.getByText('Saving…')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(1500);
    await vi.waitFor(() => expect(screen.getByText('Draft saved')).toBeTruthy());
  });

  it('stays quiet about a failed background save — the text is on the screen either way', async () => {
    vi.useFakeTimers();
    const { fetchMock } = mockApi({ draftPutFails: true });
    renderSolver(fetchMock);
    await vi.waitFor(() => expect(screen.getByRole('textbox', { name: 'Your text' })).toBeTruthy());

    write('Hei Kari');
    await vi.advanceTimersByTimeAsync(1500);

    expect(screen.queryByText('Draft saved')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your text' })).toHaveValue('Hei Kari');
  });

  it('brings back the draft left on the attempt', async () => {
    const { fetchMock } = mockApi({
      draft: {
        draftAnswer: { text: 'Halvferdig brev', ticked: ['p1'] },
        draftSavedAt: '2026-08-22T08:00:00.000Z',
      },
    });
    renderSolver(fetchMock);

    await waitFor(() => expect(field()).toHaveValue('Halvferdig brev'));
    expect(screen.getByRole('checkbox', { name: /Presenter deg selv/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('shows work already handed in as handed in, not as a draft to redo', async () => {
    const { fetchMock } = mockApi({
      last: attemptRecord(),
      draft: { draftAnswer: { text: 'eldre utkast' }, draftSavedAt: '2026-08-20T08:00:00.000Z' },
    });
    renderSolver(fetchMock);

    expect(await screen.findByText('Handed in.')).toBeInTheDocument();
    // Handed-in work outranks the draft that produced it.
    expect(screen.getByText('Levert tekst fra i går')).toBeInTheDocument();
    expect(screen.queryByText('eldre utkast')).not.toBeInTheDocument();
  });

  // OQ-110: a school that has a model read the work first.
  it('tells a school learner a model reads it first, then shows its provisional verdict', async () => {
    const { fetchMock } = mockApi({
      submit: { ...ROUTED, reviewer: 'teacher', aiFirst: true },
      attemptStatus: { status: 'ROUTED_FOR_REVIEW', provisional: true },
      lastAfterSubmit: attemptRecord({
        id: 'att-1',
        schoolId: 'school-1',
        aiFirst: true,
        provisionalVerdict: {
          outcome: 'returned',
          comment: 'Se på verbet.',
          at: '2026-11-27T10:01:00.000Z',
          countsAt: null,
        },
      }),
      aiReview: {
        outcome: 'returned',
        items: [],
        summary: 'Se på verbet.',
        marks: null,
        reviewedAt: null,
        disputedAt: null,
      },
    });
    renderSolver(fetchMock);
    await screen.findByRole('textbox', { name: 'Your text' });

    write('ett to tre fire fem');
    await userEvent.click(screen.getByRole('button', { name: 'Hand in for review' }));

    expect(await screen.findByText('Handed in.')).toBeInTheDocument();
    expect(screen.getByText(/A language model reads your work first/)).toBeInTheDocument();
    expect(
      await screen.findByText('Preliminary AI assessment: needs work.', {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'This review is wrong' })).not.toBeInTheDocument();
  });

  it('reopens waiting school work with the provisional verdict it already has', async () => {
    const { fetchMock } = mockApi({
      last: attemptRecord({
        schoolId: 'school-1',
        aiFirst: true,
        provisionalVerdict: {
          outcome: 'approved',
          comment: null,
          at: '2026-11-27T10:01:00.000Z',
          countsAt: null,
        },
      }),
      aiReview: {
        outcome: 'approved',
        items: [],
        summary: null,
        marks: null,
        reviewedAt: null,
        disputedAt: null,
      },
    });
    renderSolver(fetchMock);

    expect(await screen.findByText('Preliminary AI assessment: accepted.')).toBeInTheDocument();
  });

  // Plan 79, step 2.1c: self-study with no AI review closes the attempt as NO_REVIEWER.
  // Plan 91, 1a.4: with nobody to read it, the author's answer and the learner's own rating.
  const NO_REVIEWER_KEY = {
    status: 'NO_REVIEWER',
    templateCode: 'writing_task',
    key: {
      templateCode: 'writing_task',
      model: 'Hei Kari! Takk for sist.',
      points: [],
      rubric: null,
    },
    selfRating: null,
    selfRatedAt: null,
  };

  it('with nobody to read the text: the author’s answer and the self-rating', async () => {
    const { fetchMock, calls } = mockApi({
      submit: { ...ROUTED, reviewer: 'none' },
      key: NO_REVIEWER_KEY,
    });
    renderSolver(fetchMock);
    await screen.findByRole('textbox', { name: 'Your text' });

    write('ett to tre fire fem');
    await userEvent.click(screen.getByRole('button', { name: 'Hand in for review' }));

    expect(await screen.findByText('Done.')).toBeInTheDocument();
    expect(await screen.findByText('Hei Kari! Takk for sist.')).toBeInTheDocument();
    expect(screen.queryByText(/Your teacher responds/)).not.toBeInTheDocument();
    expect(screen.queryByText('Handed in. Nobody will read it.')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'I managed' }));
    expect(await screen.findByText('Your rating: I managed.')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/self-rating'))?.body).toEqual({ rating: 'GOOD' });
  });

  it('shows text nobody could read as handed in, with the rating asked of the attempt handed in', async () => {
    const { fetchMock, calls } = mockApi({
      last: attemptRecord({ id: 'att-old', status: 'NO_REVIEWER' }),
      key: NO_REVIEWER_KEY,
    });
    renderSolver(fetchMock);

    expect(await screen.findByText('Done.')).toBeInTheDocument();
    expect(screen.getByText('Levert tekst fra i går')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'With difficulty' })).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/attempts/att-old/key'))).toBe(true);
  });

  // Plan 91, 1.8-56: nobody asks for a rewrite of a self-checked text, so the learner may start one.
  it('lets a self-checked text be written again as a new attempt', async () => {
    const { fetchMock, calls } = mockApi({
      last: attemptRecord({ id: 'att-old', status: 'NO_REVIEWER' }),
      key: NO_REVIEWER_KEY,
    });
    renderSolver(fetchMock);

    expect(await screen.findByText('Done.')).toBeInTheDocument();
    const starts = () =>
      calls.filter((c) => c.method === 'POST' && c.path.endsWith('/attempts')).length;
    const before = starts();

    await userEvent.click(screen.getByRole('button', { name: 'Write again and hand in' }));

    const box = await screen.findByRole('textbox', { name: 'Your text' });
    expect(box).toHaveValue('');
    expect(screen.queryByText('Done.')).not.toBeInTheDocument();
    await waitFor(() => expect(starts()).toBe(before + 1));
  });

  describe('a model reads the text (plan 79, 2.3c2)', () => {
    const AI_SCORED = attemptRecord({
      id: 'att-1',
      status: 'SCORED',
      score: 80,
      passed: true,
      reviewComment: 'Teksten svarer på oppgaven.',
      scoredAt: '2026-10-24T10:00:05.000Z',
      reviewedAt: '2026-10-24T10:00:05.000Z',
      reviewedBy: 'ai',
      schoolId: null,
    });
    const AI_REVIEW = {
      outcome: 'approved',
      items: [],
      summary: 'Teksten svarer på oppgaven.',
      marks: [
        {
          criterionId: 'c1',
          criterionName: 'Oppgaveløsning',
          mark: 3,
          reason: 'Alle punkter er med.',
        },
      ],
      reviewedAt: '2026-10-24T10:00:05.000Z',
      disputedAt: null,
    };

    it('says the AI is reading it, waits, and shows the grade with its label', async () => {
      const { fetchMock } = mockApi({
        submit: { ...ROUTED, reviewer: 'ai' },
        attemptStatus: { status: 'SCORED' },
        lastAfterSubmit: AI_SCORED,
        aiReview: AI_REVIEW,
      });
      renderSolver(fetchMock);
      await screen.findByRole('textbox', { name: 'Your text' });

      write('ett to tre fire fem');
      await userEvent.click(screen.getByRole('button', { name: 'Hand in for review' }));

      expect(await screen.findByText('Handed in. The AI is reading it.')).toBeInTheDocument();
      expect(await screen.findByText('Passed', {}, { timeout: 4000 })).toBeInTheDocument();
      expect(screen.getByText('Checked by AI, not a teacher')).toBeInTheDocument();
      expect(await screen.findByText('Alle punkter er med.')).toBeInTheDocument();
      expect(screen.getAllByText('Teksten svarer på oppgaven.')).toHaveLength(1);
    });

    it('waits again for a text still routed with no school', async () => {
      const { fetchMock } = mockApi({
        last: attemptRecord({ schoolId: null }),
        attemptStatus: { status: 'ROUTED_FOR_REVIEW' },
      });
      renderSolver(fetchMock);

      expect(await screen.findByText('Handed in. The AI is reading it.')).toBeInTheDocument();
      expect(screen.queryByText(/Your teacher responds/)).not.toBeInTheDocument();
    });
  });

  it("shows the teacher's verdict when the learner comes back to a graded attempt", async () => {
    const { fetchMock } = mockApi({
      last: attemptRecord({
        status: 'SCORED',
        score: 73,
        passed: true,
        reviewComment: 'Bra jobbet, Anna!',
        scoredAt: '2026-08-21T18:00:00.000Z',
      }),
    });
    renderSolver(fetchMock);

    expect(await screen.findByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Bra jobbet, Anna!')).toBeInTheDocument();
    // A pass is the end of it; there is nothing to rewrite.
    expect(screen.queryByRole('button', { name: /Rewrite/ })).not.toBeInTheDocument();
  });

  it('draws the rubric the teacher marked, not a percentage', async () => {
    const { fetchMock } = mockApi({
      last: attemptRecord({
        status: 'SCORED',
        score: 89,
        passed: true,
        reviewComment: 'Bra jobbet!',
        rubricSnapshot: {
          criteria: [
            {
              id: 'c1',
              name: 'Innhold',
              desc: 'Alle punktene er med',
              weight: 2,
              levels: ['Mangler', 'Delvis', 'Nesten alt', 'Alle punktene er dekket'],
            },
          ],
          passScore: 4,
        },
        rubricMarks: { c1: 3 },
      }),
    });
    renderSolver(fetchMock);

    expect(await screen.findByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('6 / 6 points')).toBeInTheDocument();
    // The descriptor for the mark given — the sentence the author wrote for that level.
    expect(screen.getByText('Alle punktene er dekket')).toBeInTheDocument();
  });

  it('offers a rewrite after a returned verdict, and opens a fresh attempt for it', async () => {
    const { fetchMock } = mockApi({
      last: attemptRecord({
        status: 'RETURNED',
        passed: false,
        reviewComment: 'Se på verbtiden i andre avsnitt.',
      }),
    });
    renderSolver(fetchMock);

    await userEvent.click(await screen.findByRole('button', { name: /Rewrite and hand in again/ }));

    // A blank field for the new attempt: the submitted text is what the teacher read and
    // commented on, and it stays as it was.
    await waitFor(() => expect(field()).toHaveValue(''));
    expect(screen.getByText(/submission 2/)).toBeInTheDocument();
  });

  it('resolves a failed hand-in against the server before saying anything', async () => {
    const { fetchMock } = mockApi({
      submitFails: true,
      attemptStatus: { status: 'ROUTED_FOR_REVIEW' },
    });
    renderSolver(fetchMock);
    await screen.findByRole('textbox', { name: 'Your text' });

    write('ett to tre fire fem');
    await userEvent.click(screen.getByRole('button', { name: 'Hand in for review' }));

    // Only the response was lost: the work is with the teacher, and a second send would
    // hand in what is already there.
    expect(await screen.findByText('Handed in.')).toBeInTheDocument();
  });

  it('asks for another try when the hand-in never landed', async () => {
    const { fetchMock } = mockApi({ submitFails: true, attemptStatus: { status: 'IN_PROGRESS' } });
    renderSolver(fetchMock);
    await screen.findByRole('textbox', { name: 'Your text' });

    write('ett to tre fire fem');
    await userEvent.click(screen.getByRole('button', { name: 'Hand in for review' }));

    expect(await screen.findByText('The text was not handed in. Try again.')).toBeInTheDocument();
    expect(field()).toHaveValue('ett to tre fire fem');
  });

  describe('«Check» before hand-in (plan 84)', () => {
    it('draws no button where the school has not switched it on', async () => {
      const { fetchMock } = mockApi();
      renderSolver(fetchMock);
      await screen.findByRole('textbox', { name: 'Your text' });

      expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    });

    it('on one’s own, «Check» is the main button and comes before the hand-in (plan 91, 1a.4)', async () => {
      precheck.available = true;
      school.learner = false;
      const { fetchMock } = mockApi();
      renderSolver(fetchMock);
      await screen.findByRole('textbox', { name: 'Your text' });
      write('ett to tre fire fem');

      const check = screen.getByRole('button', { name: 'Check' });
      const done = screen.getByRole('button', { name: 'Done' });
      expect(check).toHaveAttribute('data-primary', 'true');
      expect(check.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('at a school, «Check» stays second to the hand-in', async () => {
      precheck.available = true;
      const { fetchMock } = mockApi();
      renderSolver(fetchMock);
      await screen.findByRole('textbox', { name: 'Your text' });
      write('ett to tre fire fem');

      const check = screen.getByRole('button', { name: 'Check' });
      const send = screen.getByRole('button', { name: 'Hand in for review' });
      expect(check).not.toHaveAttribute('data-primary');
      expect(send.compareDocumentPosition(check) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('rehearses the text on the open attempt and hands in nothing', async () => {
      precheck.available = true;
      const { fetchMock, calls } = mockApi();
      renderSolver(fetchMock);
      await screen.findByRole('textbox', { name: 'Your text' });

      expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
      write('ett to tre fire fem');
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));

      expect(await screen.findByText('Clear, with one slip.')).toBeInTheDocument();
      expect(screen.getByText('Check the double m.')).toBeInTheDocument();
      const check = calls.find((c) => c.path.endsWith('/attempts/att-1/check'));
      expect(check?.body).toEqual({ draftAnswer: { text: 'ett to tre fire fem', ticked: [] } });
      // Still a draft: the hand-in is there to press, and nothing was submitted.
      expect(calls.some((c) => c.path.endsWith('/submit'))).toBe(false);
      expect(screen.getByRole('button', { name: 'Hand in for review' })).toBeEnabled();
    });
  });
});
