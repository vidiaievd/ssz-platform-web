import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { CtaBand } from './cta-band';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE, STORY_COPY } from './marketing-story-support';

const meta = {
  title: 'Marketing/CtaBand',
  component: CtaBand,
  parameters: MARKETING_STORY_PARAMETERS,
  args: {
    headline: 'Open the first lesson today',
    subline: 'Courses for the exam and for work, explained in your language.',
    actions: [STORY_COPY.start, STORY_COPY.courses],
    note: STORY_COPY.freeNote,
  },
} satisfies Meta<typeof CtaBand>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoActions: Story = {};
export const Minimal: Story = {
  args: {
    headline: 'Write to us',
    subline: undefined,
    note: undefined,
    actions: [STORY_COPY.writeToUs],
  },
};
export const SignedIn: Story = {
  args: {
    actions: [{ label: 'To my dashboard', href: '/student/dashboard' }, STORY_COPY.courses],
    note: undefined,
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
