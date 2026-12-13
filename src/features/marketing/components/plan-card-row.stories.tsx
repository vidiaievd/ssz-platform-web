import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { MARKETING_FLAGS } from '../flags';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE, STORY_COPY } from './marketing-story-support';
import { PlanCardRow } from './plan-card-row';

const createWorkspace = { label: 'Create a workspace', href: '/register/tutor', signUp: true };

const meta = {
  title: 'Marketing/PlanCardRow',
  component: PlanCardRow,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-screen-xl px-4 py-12">
        <Story />
      </div>
    ),
  ],
  // Three school cards fill the width (spec 20 §5.2, block 9).
  args: {
    cards: [
      {
        plan: 'start',
        summary: 'To try the platform with a few students.',
        features: [
          'Groups, schedule, homework and work review',
          'Your own courses and the builder',
        ],
        action: { label: 'Start as a tutor', href: '/register/tutor', signUp: true },
      },
      {
        plan: 'school',
        summary: 'For a school with teachers and groups.',
        features: ['Everything in Start', 'AI review draft and AI in the builder'],
        action: STORY_COPY.writeToUs,
        highlighted: true,
      },
      {
        plan: 'largeSchool',
        summary: 'For a large school — terms by agreement.',
        features: ['Everything in School'],
        action: STORY_COPY.writeToUs,
      },
    ],
    idScope: 'school',
  },
} satisfies Meta<typeof PlanCardRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const School: Story = {};
/** Two cards sit centred in a narrower row (spec 20 §5.1, block 7). */
export const Tutor: Story = {
  args: {
    cards: [
      {
        plan: 'start',
        summary: 'To start with your first students.',
        features: ['Groups, schedule, homework and work review'],
        action: createWorkspace,
      },
      {
        plan: 'tutor',
        summary: 'For a steady practice.',
        features: ['Everything in Start', 'AI for your students, paid by you'],
        action: STORY_COPY.writeToUs,
        highlighted: true,
      },
    ],
    idScope: 'tutor',
  },
};
/** A plan announced for later leaves the row before it is laid out: two cards, no hole. */
export const AnnouncedPlanHidden: Story = {
  args: {
    cards: [
      { plan: 'free', features: ['The first lessons of every course'], action: STORY_COPY.start },
      { plan: 'plus', features: ['Every course in full'], highlighted: true },
      { plan: 'exam', features: ['Mock exam'] },
    ],
    idScope: 'student',
    flags: { ...MARKETING_FLAGS, examTrack: false },
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
