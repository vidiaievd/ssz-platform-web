'use client';

import { useCallback, useEffect, useState } from 'react';

import { readLearnerKey, readSelfRating } from './parse';
import type { AttemptKeyResponse, LearnerKey, SelfRating } from './types';

export interface AttemptKeyState {
  /** True until the first answer (or failure) is in. */
  loading: boolean;
  /** The read failed; the card says nothing about a key rather than an error. */
  failed: boolean;
  status: AttemptKeyResponse['status'] | null;
  key: LearnerKey | null;
  rating: SelfRating | null;
}

/**
 * The key and the learner's own rating of one closed attempt (platform plan 91, 1a.3a / 1a.3c).
 *
 * Read when the card mounts and again whenever `revision` changes — the solver passes the
 * status it knows, so a model's verdict landing while the screen waits opens the key at once.
 * Plain fetch rather than a query: the card is the only reader, and the key is not data to keep
 * in a cache shared with screens where it must not show.
 */
export function useAttemptKey(
  exerciseId: string,
  attemptId: string,
  revision: string,
): AttemptKeyState & { setRating: (rating: SelfRating) => void } {
  const [state, setState] = useState<AttemptKeyState>({
    loading: true,
    failed: false,
    status: null,
    key: null,
    rating: null,
  });

  useEffect(() => {
    let alive = true;
    // A re-read keeps the previous answer on screen until the new one lands.
    fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}/key`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Partial<AttemptKeyResponse>;
        if (!alive) return;
        setState({
          loading: false,
          failed: false,
          status: data.status ?? null,
          key: readLearnerKey(data.key),
          rating: readSelfRating(data.selfRating),
        });
      })
      .catch(() => {
        if (alive) setState((s) => ({ ...s, loading: false, failed: true }));
      });
    return () => {
      alive = false;
    };
  }, [exerciseId, attemptId, revision]);

  const setRating = useCallback((rating: SelfRating) => {
    setState((s) => ({ ...s, rating }));
  }, []);

  return { ...state, setRating };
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
