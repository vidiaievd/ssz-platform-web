'use client';

import { useState } from 'react';

import type { AdvisoryReview } from './types';
import { sendDispute, type DisputeRow } from './use-attempt-key';

export interface Dispute {
  busy: boolean;
  /** Why the last try was not taken; null — nothing to say. */
  problem: 'rated' | 'failed' | null;
  toggle: (row: DisputeRow, index: number, disputed: boolean) => void;
}

/** «I said something else» and «I disagree» (plan 104): the answer replaces the review shown. */
export function useDispute(
  exerciseId: string,
  attemptId: string,
  onReview: (advisory: AdvisoryReview) => void,
): Dispute {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Dispute['problem']>(null);

  function toggle(row: DisputeRow, index: number, disputed: boolean) {
    setBusy(true);
    setProblem(null);
    void sendDispute(exerciseId, attemptId, row, index, disputed).then((outcome) => {
      setBusy(false);
      if (outcome.ok) onReview(outcome.advisory);
      else setProblem(outcome.reason);
    });
  }

  return { busy, problem, toggle };
}
