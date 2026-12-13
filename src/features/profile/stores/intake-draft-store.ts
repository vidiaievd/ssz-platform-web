'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { StudentIntakeDraft } from '../lib/intake-rules';

/**
 * The onboarding questionnaire's draft (plan 97, step 12): kept in localStorage so a reload, a
 * switch of the interface language or a closed tab does not lose the answers before the one save
 * at the end. Tied to the account — another person on the same browser starts clean. Editing from
 * the settings does not use it: that starts from what is saved.
 */
type IntakeDraftState = {
  userId: string | null;
  draft: StudentIntakeDraft | null;
  stepIndex: number;
  save: (userId: string, draft: StudentIntakeDraft, stepIndex: number) => void;
  clear: () => void;
};

export const useIntakeDraftStore = create<IntakeDraftState>()(
  persist(
    (set) => ({
      userId: null,
      draft: null,
      stepIndex: 0,
      save: (userId, draft, stepIndex) => set({ userId, draft, stepIndex }),
      clear: () => set({ userId: null, draft: null, stepIndex: 0 }),
    }),
    {
      name: 'ssz:intake:v1',
      // v2 (plan 91, П-22 / П-22б): goals per language and interests in the order chosen. A draft of
      // the older shape is dropped — the learner starts the screens again from what is saved.
      version: 2,
      migrate: () => ({ userId: null, draft: null, stepIndex: 0 }),
    },
  ),
);
