'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { readAdvisory, readLearnerKey, readSelfRating } from './parse';
import type { AdvisoryReview, AttemptKeyResponse, LearnerKey, SelfRating } from './types';

/** How often the card asks again while a model reads the work (plan 91, 1.8-91). */
export const ADVISORY_POLL_MS = 3_000;
/**
 * When the card stops asking. A little past the engine's own 10 minutes, after which it reads a
 * review still pending as `unavailable` — the last answer then says so by itself.
 */
export const ADVISORY_POLL_GIVE_UP_MS = 11 * 60 * 1000;

export interface AttemptKeyState {
  /** True until the first answer (or failure) is in. */
  loading: boolean;
  /** The read failed; the card says nothing about a key rather than an error. */
  failed: boolean;
  status: AttemptKeyResponse['status'] | null;
  templateCode: string | null;
  key: LearnerKey | null;
  rating: SelfRating | null;
  /** A model's advisory review (plan 91, 1.8-91); null when none was asked for. */
  advisory: AdvisoryReview | null;
}

/**
 * The key and the learner's own rating of one closed attempt (platform plan 91, 1a.3a / 1a.3c).
 *
 * Read when the card mounts and again whenever `revision` changes — the solver passes the
 * status it knows, so a model's verdict landing while the screen waits opens the key at once.
 * Plain fetch rather than a query: the card is the only reader, and the key is not data to keep
 * in a cache shared with screens where it must not show.
 *
 * While a model's advisory review is `pending` the record is read again every few seconds, so
 * «AI is reading…» turns into the review without a reload; the learner may rate meanwhile.
 */
export function useAttemptKey(
  exerciseId: string,
  attemptId: string,
  revision: string,
): AttemptKeyState & {
  setRating: (rating: SelfRating) => void;
  setAdvisory: (advisory: AdvisoryReview) => void;
} {
  const [state, setState] = useState<AttemptKeyState>({
    loading: true,
    failed: false,
    status: null,
    templateCode: null,
    key: null,
    rating: null,
    advisory: null,
  });
  const [poll, setPoll] = useState(0);
  const pollingSince = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A re-read keeps the previous answer on screen until the new one lands.
    fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}/key`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Partial<AttemptKeyResponse>;
        if (!alive) return;
        const advisory = readAdvisory(data.advisory);
        setState({
          loading: false,
          failed: false,
          status: data.status ?? null,
          templateCode: data.templateCode ?? null,
          key: readLearnerKey(data.key),
          rating: readSelfRating(data.selfRating),
          advisory,
        });
        if (advisory?.status !== 'pending') {
          pollingSince.current = null;
          return;
        }
        const now = Date.now();
        pollingSince.current ??= now;
        if (now - pollingSince.current < ADVISORY_POLL_GIVE_UP_MS) {
          timer = setTimeout(() => setPoll((n) => n + 1), ADVISORY_POLL_MS);
        }
      })
      .catch(() => {
        if (!alive) return;
        setState((s) => ({ ...s, loading: false, failed: true }));
        // A failed read while the model reads is «not yet», as a waiting screen reads it.
        if (
          pollingSince.current !== null &&
          Date.now() - pollingSince.current < ADVISORY_POLL_GIVE_UP_MS
        ) {
          timer = setTimeout(() => setPoll((n) => n + 1), ADVISORY_POLL_MS);
        }
      });
    return () => {
      alive = false;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [exerciseId, attemptId, revision, poll]);

  const setRating = useCallback((rating: SelfRating) => {
    setState((s) => ({ ...s, rating }));
  }, []);

  const setAdvisory = useCallback((advisory: AdvisoryReview) => {
    setState((s) => ({ ...s, advisory }));
  }, []);

  return { ...state, setRating, setAdvisory };
}

export type SelfRateOutcome =
  | { ok: true; rating: SelfRating }
  /** Not this learner's to rate any more (another tab, or a verdict is coming after all). */
  | { ok: false; reason: 'closed' }
  | { ok: false; reason: 'failed' };

/**
 * Send the learner's rating. An `ALREADY_RATED` refusal is the rating another tab gave —
 * taken as the answer rather than shown as an error.
 */
export async function sendSelfRating(
  exerciseId: string,
  attemptId: string,
  rating: SelfRating,
): Promise<SelfRateOutcome> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}/self-rating`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rating }),
    });
    const body = (await res.json().catch(() => null)) as {
      rating?: unknown;
      code?: unknown;
    } | null;
    if (res.ok) {
      return { ok: true, rating: readSelfRating(body?.rating) ?? rating };
    }
    if (res.status === 409 && body?.code === 'ALREADY_RATED') {
      const given = readSelfRating(body.rating);
      if (given !== null) return { ok: true, rating: given };
    }
    if (res.status === 409) return { ok: false, reason: 'closed' };
    return { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** Which row of the review the learner disagrees with. */
export type DisputeRow = 'remarks' | 'speech-marks';

/**
 * Withdraw a remark, or disagree with a speech task's mark (plan 104). Answers the review as it
 * now stands, or `rated` — the rules of the remarks left with the rating — or `failed`.
 */
export async function sendDispute(
  exerciseId: string,
  attemptId: string,
  row: DisputeRow,
  index: number,
  disputed: boolean,
): Promise<{ ok: true; advisory: AdvisoryReview } | { ok: false; reason: 'rated' | 'failed' }> {
  try {
    const res = await fetch(
      `/api/exercises/${exerciseId}/attempts/${attemptId}/advisory/${row}/${index}`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ disputed }),
      },
    );
    if (res.status === 409) return { ok: false, reason: 'rated' };
    if (!res.ok) return { ok: false, reason: 'failed' };
    const advisory = readAdvisory(await res.json());
    return advisory === null ? { ok: false, reason: 'failed' } : { ok: true, advisory };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
