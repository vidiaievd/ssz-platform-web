'use client';

import { useCallback, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { parsePrecheckResult } from './parse';
import type { PrecheckResult } from './types';

export interface PrecheckRun {
  /** A request is in flight. */
  busy: boolean;
  /** The last check that came back; null before the first, and while a new one runs. */
  result: PrecheckResult | null;
  /** Why the last attempt to check did not come back, in the learner's words. */
  error: string | null;
  /** No more asking: the school or the plan said no, or the work is already in. */
  closed: boolean;
  /** Check this draft. Resolves to the result, or null when it did not come back. */
  run: (draftAnswer: unknown) => Promise<PrecheckResult | null>;
}

/**
 * localStorage: when this browser was told the checks are spent. Either the UTC month
 * (`YYYY-MM`) — the school's monthly limit per learner — or `{"until":"<ISO>"}`, the end of the
 * own plan's period (platform plan 96, step 5). Both forms are read: marks set before stay good.
 */
export const SPENT_MONTH_KEY = 'ssz:precheck:spent-month';

const monthOf = (now: Date) => now.toISOString().slice(0, 7);

/** The instant a stored `{"until"}` mark ends; null for any other value. */
function untilOf(stored: string): number | null {
  if (!stored.startsWith('{')) return null;
  try {
    const until = (JSON.parse(stored) as { until?: unknown }).until;
    const at = typeof until === 'string' ? Date.parse(until) : Number.NaN;
    return Number.isNaN(at) ? null : at;
  } catch {
    return null;
  }
}

/**
 * Whether the checks were already reported spent for the period that is running (platform plan
 * 91, phase 1a, point 7: an exhausted limit is told once, at the refusal, and not again until the
 * next period). The school's limit per learner runs by UTC month; the own plan's credits run to
 * its `periodEnd`. A browser that refuses storage simply asks the engine again.
 */
export function checksSpent(now: Date = new Date()): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const stored = window.localStorage.getItem(SPENT_MONTH_KEY);
    if (stored === null) return false;
    const until = untilOf(stored);
    return until !== null ? now.getTime() < until : stored === monthOf(now);
  } catch {
    return false;
  }
}

/** Marks the checks spent until `periodEnd`, else to the end of the UTC month. */
function markSpent(periodEnd: string | null, now: Date = new Date()): void {
  try {
    window.localStorage.setItem(
      SPENT_MONTH_KEY,
      periodEnd !== null ? JSON.stringify({ until: periodEnd }) : monthOf(now),
    );
  } catch {
    /* nothing to keep it in: the next exercise hears the refusal from the engine */
  }
}

/** The refusal that ends the asking until the period renews, and the renewal when it is known. */
function spentUntil(result: PrecheckResult, ownPlan: boolean): { periodEnd: string | null } | null {
  const ai = result.ai;
  if (ai.status !== 'refused') return null;
  if (ai.reason === 'learner_limit') return { periodEnd: null };
  // A school's pool is the school's to refill, any day; the own plan's renews at its period's end.
  if (ai.reason === 'pool_empty' && ownPlan) return { periodEnd: ai.periodEnd ?? null };
  return null;
}

/**
 * One solver's «Check» before hand-in: asks the engine about the attempt that is open and
 * keeps the last answer for the panel (platform plan 84, web step 8). A rehearsal leaves the
 * attempt in progress, so the same attempt can be checked again and then handed in.
 *
 * A refusal that will not change on its own — 403 (the school or the plan), 409 (already
 * handed in) — closes the control; a network or server trouble leaves it, with a line to try
 * again. A second press while one is in flight would spend a second check, hence the ref.
 */
export function usePrecheckRun(
  exerciseId: string,
  attemptId: string | null,
  /** The learner rehearses on their own plan, not a school's (plan 91, step 1a.2). */
  ownPlan = false,
): PrecheckRun {
  const t = useTranslations('ExerciseRunner.precheck');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PrecheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A period already reported spent draws no button at all — not a button that is refused.
  const [closed, setClosed] = useState(() => checksSpent());
  const inFlight = useRef(false);

  const run = useCallback(
    async (draftAnswer: unknown): Promise<PrecheckResult | null> => {
      if (attemptId === null || inFlight.current) return null;
      inFlight.current = true;
      setBusy(true);
      setError(null);
      setResult(null);
      try {
        const res = await fetch(`/api/exercises/${exerciseId}/attempts/${attemptId}/check`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ draftAnswer }),
        });
        if (res.status === 403 || res.status === 409) {
          setClosed(true);
          return null;
        }
        const parsed = res.ok ? parsePrecheckResult(await res.json().catch(() => null)) : null;
        if (parsed === null) {
          setError(t('failed'));
          return null;
        }
        setResult(parsed);
        // Told once, here: the line stays under this exercise, the next ones draw no button.
        const spent = spentUntil(parsed, ownPlan);
        if (spent !== null) markSpent(spent.periodEnd);
        return parsed;
      } catch {
        setError(t('failed'));
        return null;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [exerciseId, attemptId, ownPlan, t],
  );

  return { busy, result, error, closed, run };
}
