'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';

import type {
  AnswerQuestionRequest,
  AnswerQuestionResponse,
  AttemptRecord,
  CheckRowRequest,
  CheckRowResponse,
  DraftResponse,
  AttemptStatus,
  AttemptStatusResponse,
  LastAttemptResponse,
  MinimalPairsProbe,
  RevealAnswersResponse,
  SaveDraftRequest,
  SaveDraftResponse,
  SelfCheckRequest,
  SelfCheckResponse,
  StartAttemptRequest,
  StartAttemptResponse,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
} from '../types/attempts';
import { SCHOOL_NOT_ACTIVE_EVENT, rememberSchoolRefusal } from '@/features/school-lifecycle/types';

/**
 * The exercise-engine attempt flow: start, check, and — only if asked — reveal.
 *
 * Mutations rather than queries throughout, including `start`: starting an attempt
 * writes a row, publishes an event and can conflict with one already running. Caching
 * it as a query would silently resume someone else's idea of where they were.
 */

/**
 * A failed attempt call, with the status kept.
 *
 * Which failure it was matters to the runner in at least one place: a self-check
 * refused for want of budget (422) is a button to put away, while anything else is a
 * button to offer again.
 */
export class AttemptRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The machine-readable reason, where the route sends one (`RA_RECORDING_LENGTH`, …). */
    readonly code: string | null = null,
    /** The items a refusal is about — the prompts whose recordings `read_aloud` refused. */
    readonly itemIds: string[] = [],
    /** How many sittings `minimal_pairs` allows, on its `MP_SITTINGS_SPENT` refusal. */
    readonly allowed: number | null = null,
  ) {
    super(message);
    this.name = 'AttemptRequestError';
  }
}

async function post<TResponse>(url: string, body?: unknown): Promise<TResponse> {
  return send('POST', url, body);
}

async function put<TResponse>(url: string, body?: unknown): Promise<TResponse> {
  return send('PUT', url, body);
}

async function send<TResponse>(
  method: 'POST' | 'PUT',
  url: string,
  body?: unknown,
): Promise<TResponse> {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as {
      error?: string;
      code?: unknown;
      itemIds?: unknown;
      allowed?: unknown;
    } | null;
    if (res.status === 409 && problem?.code === 'SCHOOL_NOT_ACTIVE' && typeof window !== 'undefined') {
      // The school is read only (plan 90, phase 5): one listener words it for every runner.
      rememberSchoolRefusal((problem as { schoolStatus?: unknown }).schoolStatus);
      window.dispatchEvent(
        new CustomEvent(SCHOOL_NOT_ACTIVE_EVENT, {
          detail: { status: (problem as { schoolStatus?: unknown }).schoolStatus },
        }),
      );
    }
    throw new AttemptRequestError(
      problem?.error ?? `Request failed with ${res.status}`,
      res.status,
      typeof problem?.code === 'string' ? problem.code : null,
      Array.isArray(problem?.itemIds)
        ? problem.itemIds.filter((x): x is string => typeof x === 'string')
        : [],
      typeof problem?.allowed === 'number' ? problem.allowed : null,
    );
  }
  return res.json() as Promise<TResponse>;
}

/**
 * The last finished attempt at this exercise, or `null` if there is none.
 *
 * A plain function rather than a hook, because the runner asks for it at one moment —
 * just after the attempt opens, when there are finally gaps for a saved answer to go
 * into — and not as state to be watched. It never rejects: a history lookup that fails
 * leaves the learner where they would have been anyway, at an exercise with nothing
 * restored, and that is not worth an error screen over a working exercise.
 */
export async function fetchLastAttempt(exerciseId: string): Promise<AttemptRecord | null> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts`);
    if (!res.ok) return null;
    const data = (await res.json()) as LastAttemptResponse;
    return data.attempt ?? null;
  } catch {
    return null;
  }
}

/**
 * Whether this learner has an open attempt the engine will resume — one with checked items
 * on it (plan 68, Q6-A). Never rejects: a lookup that fails is read as «no», which shows the
 * start card, and starting from it still joins the open attempt.
 */
export async function fetchResumable(exerciseId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts`);
    if (!res.ok) return false;
    const data = (await res.json()) as LastAttemptResponse;
    return data.resumable === true;
  } catch {
    return false;
  }
}

/**
 * The draft saved on this learner's open attempt, or `null` (none, or the lookup failed).
 *
 * Read without starting anything (plan 90, live check block 12): the reader uses it where a
 * school that stopped refuses new attempts, to show a draft begun before that read only.
 */
export async function fetchOpenDraft(exerciseId: string): Promise<unknown | null> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts`);
    if (!res.ok) return null;
    const data = (await res.json()) as LastAttemptResponse;
    return data.openDraft ?? null;
  } catch {
    return null;
  }
}

/**
 * Handed-in free-form work as the learner should read it (plan 79, steps 2.1d and 2.3c2):
 * closed by the auto-check (`passed`), waiting for a teacher (`review`), being read by a
 * model (`ai` — seconds, not days), or with nobody to read it (`unread` — no school, no AI
 * review on the learner's plan). `dropped` is `unread` reached the other way: the model was
 * to read it, could not, and closed it — seen only by the screen that waited. The last two
 * are final and must not be told as «your teacher will look at it».
 */
export type HandedIn = 'passed' | 'review' | 'ai' | 'unread' | 'advised' | 'dropped';

/**
 * `advised` (plan 91, 1.8-91) is `unread` with a model's advisory review on the way: closed
 * as `NO_REVIEWER`, rated by the learner, the model only suggests the rating. Every screen
 * that offers the learner's own rating treats the two alike; only the wording differs.
 */
export function ratesOwnWork(handedIn: HandedIn | null): boolean {
  return handedIn === 'unread' || handedIn === 'advised';
}

/** What the submit response says, the moment the work is in. */
export function handedInFromSubmit(data: SubmitAnswerResponse): HandedIn {
  if (!data.requiresReview) return 'passed';
  if (data.reviewer === 'none') return 'unread';
  if (data.reviewer === 'advisory') return 'advised';
  return data.reviewer === 'ai' ? 'ai' : 'review';
}

/**
 * What a finished attempt read back later says. Routed work with no school waits for a
 * model — the engine routes it so only when one may read it (step 2.1c). A record from an
 * engine that does not send `schoolId` reads as a teacher's, as it did before the step.
 */
export function handedInFromStatus(
  status: AttemptStatus,
  schoolId?: string | null,
  /** The record's `advisory` (plan 91, 1.8-91): a model was asked to read this closed work. */
  advisory?: unknown,
): HandedIn {
  if (status === 'ROUTED_FOR_REVIEW') return schoolId === null ? 'ai' : 'review';
  if (status === 'NO_REVIEWER') return advisory != null ? 'advised' : 'unread';
  return 'passed';
}

/** How often a screen waiting on a model asks, and how long before it stops asking. */
export const AI_VERDICT_POLL_MS = 2_000;
export const AI_VERDICT_GIVE_UP_MS = 90_000;

/**
 * The status of one attempt, or `null` when asking failed. A waiting screen reads a failure
 * as «not yet» and asks again: the work is in either way.
 */
async function fetchAttemptStatus(
  exerciseId: string,
  attemptId: string,
): Promise<AttemptStatus | null> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}`);
    if (!res.ok) return null;
    return ((await res.json()) as AttemptStatusResponse).status;
  } catch {
    return null;
  }
}

/**
 * Waits for a model's verdict on work just handed in (plan 79, step 2.3c2).
 *
 * The model answers in seconds, so the screen that said «the AI is reading it» stays and
 * asks — the status only, every couple of seconds — and hands the whole attempt to
 * `onSettled` once it leaves the queue: scored, returned, or closed as `NO_REVIEWER` when
 * no model could read it. After `AI_VERDICT_GIVE_UP_MS` it stops and answers `slow`: the
 * verdict will still come, to «My work», and a loop with no end is not worth the requests.
 *
 * Returns `null` while not waiting, `reading` while asking, `slow` once it gave up.
 */
export function useAiVerdictWait(
  exerciseId: string,
  attemptId: string | null,
  waiting: boolean,
  onSettled: (attempt: AttemptRecord) => void,
): 'reading' | 'slow' | null {
  /** The attempt the wait gave up on; a new attempt starts reading again. */
  const [slowFor, setSlowFor] = useState<string | null>(null);
  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  });

  useEffect(() => {
    if (!waiting || attemptId === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    const tick = async () => {
      const status = await fetchAttemptStatus(exerciseId, attemptId);
      if (cancelled) return;
      if (status !== null && status !== 'ROUTED_FOR_REVIEW') {
        const attempt = await fetchLastAttempt(exerciseId);
        if (cancelled) return;
        // Another attempt on top means the learner moved on; there is nothing to show here.
        if (attempt !== null && attempt.id === attemptId) settled.current(attempt);
        return;
      }
      if (Date.now() - startedAt >= AI_VERDICT_GIVE_UP_MS) {
        setSlowFor(attemptId);
        return;
      }
      timer = setTimeout(() => void tick(), AI_VERDICT_POLL_MS);
    };
    timer = setTimeout(() => void tick(), AI_VERDICT_POLL_MS);

    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [exerciseId, attemptId, waiting]);

  if (!waiting || attemptId === null) return null;
  return slowFor === attemptId ? 'slow' : 'reading';
}

/**
 * How a failed `submit` actually left things (47.0.B).
 *
 * A failed check does not mean a failed submission: the engine has already accepted the
 * work by the time it is scored or routed, so a request that reaches that far and then
 * loses its response on the way back must not be treated the same as one that never
 * arrived. `'delivered'` — the attempt moved on without this screen's help, and the
 * right thing is to say so, calmly, with no button. `'not-delivered'` — nothing
 * happened; the work is still in hand and worth another try. `'unconfirmed'` — even the
 * question could not be answered, so neither "sent" nor "lost" would be honest; only
 * "couldn't tell" is.
 */
export type SubmitFailureResolution = 'delivered' | 'not-delivered' | 'unconfirmed';

function resolveByStatus(status: AttemptStatus): SubmitFailureResolution {
  switch (status) {
    case 'IN_PROGRESS':
    case 'ABANDONED':
      // `submit` requires IN_PROGRESS, so either one means it never took effect.
      return 'not-delivered';
    case 'SUBMITTED':
    case 'ROUTED_FOR_REVIEW':
    case 'NO_REVIEWER':
    case 'SCORED':
    case 'RETURNED':
      // RETURNED is reachable only through ROUTED_FOR_REVIEW: a teacher who has already
      // reviewed and sent the work back is proof it was delivered, not evidence it wasn't.
      return 'delivered';
  }
}

/**
 * Asks the engine what became of an attempt after its `submit` call failed. Never
 * rejects: a check that itself fails to answer is exactly the case this exists to
 * report, not a reason to throw past the caller.
 */
export async function resolveSubmitFailure(
  exerciseId: string,
  attemptId: string,
): Promise<SubmitFailureResolution> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}`);
    if (!res.ok) return 'unconfirmed';
    const data = (await res.json()) as AttemptStatusResponse;
    return resolveByStatus(data.status);
  } catch {
    return 'unconfirmed';
  }
}

export function useStartAttempt(exerciseId: string) {
  return useMutation<StartAttemptResponse, Error, StartAttemptRequest>({
    mutationFn: (body) => post(`/api/exercises/${exerciseId}/attempts`, body),
  });
}

export function useSubmitAnswer(exerciseId: string, attemptId: string | null) {
  return useMutation<SubmitAnswerResponse, Error, SubmitAnswerRequest>({
    mutationFn: (body) => {
      if (attemptId === null) throw new Error('No attempt in progress');
      return post(`/api/exercises/${exerciseId}/attempts/${attemptId}/submit`, body);
    },
  });
}

/**
 * The mid-attempt "how am I doing?" of `error_correction`.
 *
 * A mutation, and not only for the write it makes: each call spends one of the
 * author's self-checks, so it must happen when the learner asks and never as a
 * refetch behind their back.
 */
export function useSelfCheck(exerciseId: string, attemptId: string | null) {
  return useMutation<SelfCheckResponse, Error, SelfCheckRequest>({
    mutationFn: (body) => {
      if (attemptId === null) throw new Error('No attempt in progress');
      return post(`/api/exercises/${exerciseId}/attempts/${attemptId}/self-check`, body);
    },
  });
}

/**
 * Hand in one question of a set — `short_answer` writes, `multiple_choice` picks.
 *
 * A mutation, and the plainest one here. The attempt stays in progress and gains one
 * answered question, graded on the server — for `short_answer` because the phrases the
 * answer is matched against *are* the answer, for `multiple_choice` because the retry
 * and the 50/50 mean nothing once the browser knows the key (plan 53 §3.2). Whether a
 * second try is allowed is the attempt's business and is refused upstream, which is
 * where "irreversible" has to live: a button is not a rule.
 *
 * Generic in the verdict rather than returning the union: the two templates hand back
 * different shapes, and a caller that has to narrow what it asked for would narrow it
 * wrongly on the first refactor. `templateCode` on the response says which arrived.
 */
export function useAnswerQuestion<Result>(exerciseId: string, attemptId: string | null) {
  return useMutation<AnswerQuestionResponse<Result>, Error, AnswerQuestionRequest>({
    mutationFn: (body) => {
      if (attemptId === null) throw new Error('No attempt in progress');
      return post(`/api/exercises/${exerciseId}/attempts/${attemptId}/answers`, body);
    },
  });
}

/**
 * The probe a `minimal_pairs` sitting is on (plan 72 §3.6).
 *
 * A mutation although it writes nothing: it is asked for at a moment — the start, «Neste» — and
 * its answer carries a signed link that a cache would hand back after it died. Asking twice
 * returns the same probe until it is answered, so a reload lands where the learner was.
 *
 * The attempt is the variable rather than a hook argument: the first probe is asked for in the
 * same breath as the start that named the attempt, before any render could pass it down.
 */
export function useHandOutProbe(exerciseId: string) {
  return useMutation<MinimalPairsProbe, Error, string>({
    mutationFn: (attemptId) => post(`/api/exercises/${exerciseId}/attempts/${attemptId}/items`),
  });
}

/**
 * Check one sentence of a `sentence_schema` set, or ask to be shown it.
 *
 * The board goes up rather than the verdict coming down, for the reason the type was
 * rewritten: which field a piece belongs in is the answer, and it never reaches the
 * browser (plan 52 §3.2). Unlimited — being wrong here is a step in solving, not a
 * verdict — until the sentence closes by being solved or shown.
 *
 * The attempt stays in progress. It is closed by `POST /submit` with every board in one
 * aggregate, which regrades all of them.
 */
export function useCheckRow(exerciseId: string, attemptId: string | null) {
  return useMutation<CheckRowResponse, Error, CheckRowRequest>({
    mutationFn: (body) => {
      if (attemptId === null) throw new Error('No attempt in progress');
      return post(`/api/exercises/${exerciseId}/attempts/${attemptId}/rows`, body);
    },
  });
}

/**
 * Autosave, for the one template whose unfinished work is worth keeping.
 *
 * A mutation rather than anything automatic: what is saved and when is the runner's
 * decision — it debounces, and it stops the moment the draft phase ends. The response
 * carries the server's own timestamp, which is what the runner shows; a client clock is
 * not evidence that anything was stored.
 */
export function useSaveDraft(exerciseId: string, attemptId: string | null) {
  return useMutation<SaveDraftResponse, Error, SaveDraftRequest>({
    mutationFn: (body) => {
      if (attemptId === null) throw new Error('No attempt in progress');
      return put(`/api/exercises/${exerciseId}/attempts/${attemptId}/draft`, body);
    },
  });
}

/**
 * The draft already on this attempt, for a learner coming back to unfinished writing.
 *
 * Never rejects, like `fetchLastAttempt`: a restore that cannot be answered leaves the
 * learner at an empty field, which is where they would have been without it, and that is
 * not worth an error screen over an exercise that works.
 */
export async function fetchDraft(
  exerciseId: string,
  attemptId: string,
): Promise<DraftResponse | null> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}/draft`);
    if (!res.ok) return null;
    return (await res.json()) as DraftResponse;
  } catch {
    return null;
  }
}

export function useRevealAnswers(exerciseId: string, attemptId: string | null) {
  return useMutation<RevealAnswersResponse, Error, void>({
    mutationFn: () => {
      if (attemptId === null) throw new Error('No attempt in progress');
      return post(`/api/exercises/${exerciseId}/attempts/${attemptId}/reveal`);
    },
  });
}
