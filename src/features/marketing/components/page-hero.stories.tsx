import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { DARK, MARKETING_STORY_PARAMETERS, PHONE, STORY_COPY } from './marketing-story-support';
import { PageHero } from './page-hero';
import { ProductShot } from './product-shot';

const meta = {
  title: 'Marketing/PageHero',
  component: PageHero,
  parameters: MARKETING_STORY_PARAMETERS,
  args: {
    headline: STORY_COPY.homeHeadline,
    subline: STORY_COPY.homeSubline,
    actions: [STORY_COPY.start, STORY_COPY.courses],
    note: STORY_COPY.freeNote,
    shot: (
      <ProductShot
        shot="precheckAnswer"
        caption="«Check» before hand-in: the places to fix are marked"
        priority
      />
    ),
  },
} satisfies Meta<typeof PageHero>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithScreen: Story = {};
export const Minimal: Story = {
  args: {
    headline: 'Questions and answers',
    subline: undefined,
    note: undefined,
    shot: undefined,
    actions: [STORY_COPY.start],
  },
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
export const PhoneDark: Story = { globals: { ...PHONE, ...DARK } };
