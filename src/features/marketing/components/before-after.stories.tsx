import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { BeforeAfter } from './before-after';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';

const meta = {
  title: 'Marketing/BeforeAfter',
  component: BeforeAfter,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    pairs: [
      {
        before: 'Homework sent in a chat, answers lost in the thread',
        after: 'Homework in the student’s queue, answers in one place',
      },
      {
        before: 'A spreadsheet of who paid and who came',
        after: 'A group with its schedule and its log',
      },
      {
        before: 'Every essay read from scratch',
        after: 'An AI draft of the review you keep, edit or discard',
      },
    ],
  },
} satisfies Meta<typeof BeforeAfter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Three: Story = {};
export const Minimal: Story = {
  args: {
    pairs: [{ before: 'Homework sent in a chat', after: 'Homework in the student’s queue' }],
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
