import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GraduationCap, School, UserRound } from 'lucide-react';

import { AudienceCard } from './audience-card';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';

const meta = {
  title: 'Marketing/AudienceCard',
  component: AudienceCard,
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
    icon: UserRound,
    title: 'For tutors',
    body: 'Your students, homework and review — in one place.',
    href: '/for-tutors',
    linkLabel: 'For tutors',
  },
} satisfies Meta<typeof AudienceCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = {};
export const Minimal: Story = { args: { icon: undefined } };
export const Row: Story = {
  parameters: { row: true },
  render: () => (
    <div className="grid gap-5 md:grid-cols-3">
      <AudienceCard
        icon={GraduationCap}
        title="For learners"
        body="Lessons, feedback and review for the exam and for work."
        href="/features"
        linkLabel="What the platform does"
      />
      <AudienceCard
        icon={UserRound}
        title="For tutors"
        body="Your students, homework and review — in one place."
        href="/for-tutors"
        linkLabel="For tutors"
      />
      <AudienceCard
        icon={School}
        title="For schools"
        body="Teachers, groups, schedule, courses and work review in one system."
        href="/for-schools"
        linkLabel="For schools"
      />
    </div>
  ),
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
