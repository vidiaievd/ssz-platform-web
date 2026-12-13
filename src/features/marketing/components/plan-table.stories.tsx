import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';
import { PlanTable } from './plan-table';

const meta = {
  title: 'Marketing/PlanTable',
  component: PlanTable,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-screen-lg px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: {
    caption: 'Plans for teachers compared',
    plans: ['start', 'tutor', 'school', 'largeSchool'],
    rows: [
      {
        feature: 'Groups, schedule, homework, review queue',
        values: { start: true, tutor: true, school: true, largeSchool: true },
      },
      {
        feature: 'Your own courses and the exercise builder',
        values: { start: true, tutor: true, school: true, largeSchool: true },
      },
      {
        feature: 'AI draft of a review for the teacher',
        values: { start: 'try it', tutor: true, school: true, largeSchool: true },
      },
      {
        feature: 'AI for students, paid by the school',
        values: {
          start: false,
          tutor: 'with a cap per student',
          school: 'with a cap per student',
          largeSchool: true,
        },
      },
    ],
  },
} satisfies Meta<typeof PlanTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Teachers: Story = {};
export const Minimal: Story = {
  args: {
    caption: 'Learner plans compared',
    plans: ['free', 'plus', 'exam'],
    rows: [{ feature: 'Every course in full', values: { free: false, plus: true, exam: true } }],
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
