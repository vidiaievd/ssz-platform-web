import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';
import { ProductShot } from './product-shot';
import { StepList } from './step-list';

const meta = {
  title: 'Marketing/StepList',
  component: StepList,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-screen-xl px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    steps: [
      {
        title: 'Lesson',
        body: 'A text with translation and audio.',
        shot: (
          <ProductShot
            shot="lessonText"
            caption="A lesson text with the translation of a paragraph"
          />
        ),
      },
      {
        title: 'Exercise with feedback',
        body: 'What is wrong and why.',
        shot: (
          <ProductShot shot="precheckAnswer" caption="An answer with the places to fix marked" />
        ),
      },
      {
        title: 'Review',
        body: 'The mistake returns on the right day.',
        shot: <ProductShot shot="reviewQueueRule" caption="A rule with the date it comes back" />,
      },
    ],
  },
} satisfies Meta<typeof StepList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeWithScreens: Story = {};
export const Minimal: Story = {
  args: {
    steps: [
      { title: 'Create a workspace', body: 'Free for up to five students.' },
      { title: 'Invite your students', body: 'By e-mail or with a link.' },
    ],
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
