import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { SrsEntry } from './entry';

const meta = {
  title: 'Learning/SrsEntry',
  component: SrsEntry,
} satisfies Meta<typeof SrsEntry>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Due: Story = {
  args: { wordsDue: 12, exercises: [], reviewedToday: 8, dailyLimit: 200, onStart: () => {} },
};

/**
 * The day's quota is met. The screen offers rather than refuses: finishing is the
 * primary action, carrying on the secondary one — and both are reachable by keyboard,
 * which the disabled button this replaced was not.
 */
export const QuotaMet: Story = {
  args: { wordsDue: 12, exercises: [], reviewedToday: 200, dailyLimit: 200, onStart: () => {} },
};

export const CaughtUp: Story = {
  args: { wordsDue: 0, exercises: [], reviewedToday: 40, dailyLimit: 200, onStart: () => {} },
};

/** Only exercises are due (plan 96, П-17): no session to start, the list beside it. */
export const ExercisesOnly: Story = {
  args: {
    wordsDue: 0,
    exercises: [
      { exerciseId: 'ex-1', title: 'Familien', dueAt: '2026-12-01T08:00:00.000Z' },
      { exerciseId: 'ex-2', title: null, dueAt: '2026-12-02T08:00:00.000Z' },
    ],
    reviewedToday: 0,
    dailyLimit: 200,
    onStart: () => {},
  },
};
