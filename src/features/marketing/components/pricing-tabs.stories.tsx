import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { DARK, MARKETING_STORY_PARAMETERS, PHONE, STORY_COPY } from './marketing-story-support';
import { PlanCard } from './plan-card';
import { PlanTable } from './plan-table';
import { PricingTabs, type PricingPanel } from './pricing-tabs';

const learnerCards = (billing: 'month' | 'year') => (
  <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
    <PlanCard
      plan="free"
      features={['The first lessons of every course', 'Words and review']}
      action={STORY_COPY.start}
      billing={billing}
      idScope={`student-${billing}`}
    />
    <PlanCard
      plan="plus"
      features={['Every course in full', 'Pronunciation sessions — up to three a day']}
      highlighted
      billing={billing}
      idScope={`student-${billing}`}
    />
  </div>
);

const panels: Record<'student' | 'tutor' | 'school', PricingPanel> = {
  student: {
    cards: learnerCards('month'),
    yearlyCards: learnerCards('year'),
    details: (
      <PlanTable
        caption="Learner plans: what is included"
        plans={['free', 'plus']}
        rows={[
          { feature: 'Courses', values: { free: 'First lessons', plus: 'All in full' } },
          { feature: 'Words and review', values: { free: true, plus: true } },
          { feature: 'Reading aloud assessed by sounds', values: { free: false, plus: true } },
        ]}
      />
    ),
  },
  tutor: {
    cards: (
      <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
        <PlanCard plan="start" features={[]} idScope="tutor" />
        <PlanCard
          plan="tutor"
          features={[]}
          action={STORY_COPY.writeToUs}
          highlighted
          idScope="tutor"
        />
      </div>
    ),
    details: null,
  },
  school: {
    cards: (
      <div className="grid gap-5 md:grid-cols-3">
        <PlanCard plan="start" features={[]} idScope="school" />
        <PlanCard
          plan="school"
          features={[]}
          action={STORY_COPY.writeToUs}
          highlighted
          idScope="school"
        />
        <PlanCard plan="largeSchool" features={[]} action={STORY_COPY.writeToUs} idScope="school" />
      </div>
    ),
    details: null,
  },
};

const meta = {
  title: 'Marketing/PricingTabs',
  component: PricingTabs,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-screen-xl px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    initial: 'student',
    labels: {
      tablist: 'Who the plan is for',
      tabs: { student: 'Learners', tutor: 'Tutors', school: 'Schools' },
      billing: 'Billing period',
      month: 'Monthly',
      year: 'Yearly',
    },
    panels,
  },
} satisfies Meta<typeof PricingTabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Learner: Story = {};
export const School: Story = { args: { initial: 'school' } };
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
