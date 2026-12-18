import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { FaqList } from './faq-list';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';

const meta = {
  title: 'Marketing/FaqList',
  component: FaqList,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    items: [
      {
        question: 'Who reviews my answers?',
        answer:
          'The review is done by AI. It helps you see the mistake; it does not replace an examiner.',
      },
      {
        question: 'What happens to my recordings?',
        answer: 'Your recording is deleted as soon as it has been assessed.',
      },
      {
        question: 'Do I need a card to start?',
        answer: 'No. The first lessons of every course are free, and no card is asked for.',
      },
    ],
  },
} satisfies Meta<typeof FaqList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Three: Story = {};
export const Minimal: Story = {
  args: {
    items: [
      { question: 'Do I need a card to start?', answer: 'No.' },
      { question: 'Is there an app?', answer: 'Yes, for Android.' },
    ],
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
