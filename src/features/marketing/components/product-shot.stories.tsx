import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';
import { ProductShot } from './product-shot';

const meta = {
  title: 'Marketing/ProductShot',
  component: ProductShot,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    shot: 'reviewQueueAiDraft',
    caption: 'The review queue with an AI draft for the teacher',
  },
} satisfies Meta<typeof ProductShot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DesktopPlaceholder: Story = {};
export const PhonePlaceholder: Story = {
  args: {
    shot: 'soundSessionStep',
    caption: 'A session step: the word, its model and your recording',
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
