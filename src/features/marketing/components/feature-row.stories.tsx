import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { FeatureRow } from './feature-row';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';
import { ProductShot } from './product-shot';

const meta = {
  title: 'Marketing/FeatureRow',
  component: FeatureRow,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-screen-xl px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    claim: 'Pronunciation, reviewed sound by sound',
    body: 'The platform hears which sound did not work, explains in your language how to place it, and brings it back into practice.',
    shot: (
      <ProductShot
        shot="soundFeedbackCard"
        caption="The card of a sound: what was heard and how to place it"
      />
    ),
    link: { label: 'More about pronunciation', href: '/features/pronunciation' },
  },
} satisfies Meta<typeof FeatureRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ScreenOnTheRight: Story = {};
export const ScreenOnTheLeft: Story = {
  args: {
    reverse: true,
    claim: 'A mistake is not lost',
    body: 'Words, rules and sounds return on the day you begin to forget them.',
    shot: (
      <ProductShot shot="reviewQueueRule" caption="Review: a rule with the date it comes back" />
    ),
  },
};
export const Minimal: Story = { args: { shot: undefined, link: undefined } };
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
