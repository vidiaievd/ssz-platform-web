import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { MARKETING_FACTS } from '../facts';
import { FactStrip } from './fact-strip';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';

const meta = {
  title: 'Marketing/FactStrip',
  component: FactStrip,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    facts: [
      { value: String(MARKETING_FACTS.exerciseTypes), label: 'kinds of exercises' },
      { value: String(MARKETING_FACTS.explanationLanguages), label: 'languages of explanation' },
      { value: MARKETING_FACTS.courseLevels, label: 'course levels' },
      { value: 'Offline', label: 'lessons and words in the app' },
    ],
  },
} satisfies Meta<typeof FactStrip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Four: Story = {};
export const Minimal: Story = {
  args: {
    facts: [
      { value: '20', label: 'kinds of exercises' },
      { value: '4', label: 'languages of explanation' },
      { value: 'B1–B2', label: 'course levels' },
    ],
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
