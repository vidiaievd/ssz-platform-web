import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { CourseCardGrid, type MarketingCourse } from './course-card-grid';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';

const COURSES: MarketingCourse[] = [
  {
    id: '1',
    slug: 'norsk-for-it',
    title: 'Norsk for IT',
    description:
      'Twelve texts from a Norwegian IT team: stand-ups, incidents, code review and the first week at work.',
    targetLanguage: 'nb',
    difficultyLevel: 'B1',
    lessonCount: 12,
    freeLessonCount: 3,
  },
  {
    id: '2',
    slug: null,
    title: 'Norsk uttale',
    description:
      'The sounds of Norwegian one by one, with a model to listen to and a review of your own recording.',
    targetLanguage: 'nb',
    difficultyLevel: 'A2',
  },
  {
    id: '3',
    slug: 'ny-i-norge',
    title: 'Ny i Norge',
    description: null,
    targetLanguage: 'nb',
    difficultyLevel: 'A2',
    lessonCount: 1,
    freeLessonCount: 1,
  },
];

const meta = {
  title: 'Marketing/CourseCards',
  component: CourseCardGrid,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-screen-xl px-4 py-12">
        <Story />
      </div>
    ),
  ],
  args: { courses: COURSES },
} satisfies Meta<typeof CourseCardGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Three: Story = {};
export const Minimal: Story = { args: { courses: COURSES.slice(0, 1) } };
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
