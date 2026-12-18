import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AudioLines, BookOpen, Repeat, Smartphone } from 'lucide-react';

import { FeatureTile, FeatureTileGrid } from './feature-tile';
import { DARK, MARKETING_STORY_PARAMETERS, PHONE } from './marketing-story-support';

const meta = {
  title: 'Marketing/FeatureTile',
  component: FeatureTile,
  parameters: MARKETING_STORY_PARAMETERS,
  decorators: [
    // One tile stands at a tile's width; a grid (`parameters.row`) gets the page's width.
    (Story, ctx) => (
      <div className={`mx-auto px-4 py-12 ${ctx.parameters.row ? 'max-w-screen-xl' : 'max-w-sm'}`}>
        <Story />
      </div>
    ),
  ],
  args: {
    icon: AudioLines,
    title: 'Pronunciation',
    body: 'Which sound did not work and how to place it — explained in your language.',
    link: { label: 'More about pronunciation', href: '/features/pronunciation' },
  },
} satisfies Meta<typeof FeatureTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithLink: Story = {};
export const Minimal: Story = { args: { icon: undefined, link: undefined } };
export const Soon: Story = {
  args: {
    icon: Smartphone,
    title: 'Phone, without a network',
    body: 'Lessons and words in the app, offline too.',
    link: undefined,
    soon: 'Coming soon',
  },
};
export const Grid: Story = {
  parameters: { row: true },
  render: () => (
    <FeatureTileGrid>
      <FeatureTile
        icon={BookOpen}
        title="Lessons and reading"
        body="Paragraph translation, a word's meaning at a tap, audio of the text."
      />
      <FeatureTile
        icon={AudioLines}
        title="Pronunciation"
        body="Which sound did not work and how to place it — explained in your language."
        link={{ label: 'More about pronunciation', href: '/features/pronunciation' }}
      />
      <FeatureTile
        icon={Repeat}
        title="Grammar rules"
        body="A rule you got wrong comes back in review."
        soon="Coming soon"
      />
    </FeatureTileGrid>
  ),
};
export const Dark: Story = { globals: DARK };
export const Phone: Story = { globals: PHONE };
