import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { MARKETING_FLAGS } from '../flags';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE, STORY_COPY } from './marketing-story-support';
import { PlanCard } from './plan-card';

const meta = {
  title: 'Marketing/PlanCard',
  component: PlanCard,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    // One card stands at a card's width; a row (`parameters.row`) gets the page's width.
    (Story, ctx) => (
      <div className={`mx-auto px-4 py-12 ${ctx.parameters.row ? 'max-w-screen-xl' : 'max-w-sm'}`}>
        <Story />
      </div>
    ),
  ],
  args: {
    plan: 'plus',
    summary: 'Every course and full feedback.',
    features: [
      'Every course in full',
      'Feedback before hand-in, fair use',
      'Up to 3 pronunciation sessions a day',
    ],
    action: STORY_COPY.start,
    highlighted: true,
  },
} satisfies Meta<typeof PlanCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plus: Story = {};
export const Minimal: Story = {
  args: { plan: 'free', summary: undefined, features: [], action: undefined, highlighted: false },
};
export const SchoolEarlyAccess: Story = {
  args: {
    plan: 'school',
    summary: undefined,
    features: ['Groups, schedule, homework, review queue'],
    action: STORY_COPY.writeToUs,
    highlighted: false,
  },
};
export const LargeSchoolByAgreement: Story = {
  args: {
    plan: 'largeSchool',
    summary: undefined,
    features: [],
    action: STORY_COPY.writeToUs,
    highlighted: false,
  },
};
export const ExamWithFlagOn: Story = {
  args: {
    plan: 'exam',
    features: ['Mock exam'],
    flags: { ...MARKETING_FLAGS, examTrack: true },
    highlighted: false,
  },
};
export const Row: Story = {
  parameters: { row: true },
  render: () => (
    <div className="grid gap-5 md:grid-cols-3">
      <PlanCard
        plan="free"
        features={['The first lessons of every course']}
        action={STORY_COPY.start}
      />
      <PlanCard
        plan="plus"
        features={['Every course in full']}
        action={STORY_COPY.start}
        highlighted
      />
      <PlanCard plan="exam" features={['Mock exam']} />
    </div>
  ),
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
