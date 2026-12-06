// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import messages from '../../../../../messages/en/Pronunciation.json';
import type { ReferenceClip } from '../types';
import { ClipButtons } from './clip-buttons';

const clip = (word: string): ReferenceClip => ({ word, url: `https://media/${word}.mp3`, mimeType: 'audio/mpeg' });

function renderButtons(clips: ReferenceClip[], wordClips: Record<string, string> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
      <ClipButtons clips={clips} wordClips={wordClips} />
    </NextIntlClientProvider>,
  );
}

describe('ClipButtons', () => {
  it('labels a single carrier frame «Listen», not by its word, beside «Word»', () => {
    renderButtons([clip('rød')], { rød: 'https://media/rød.wav' });
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['Listen', 'Word']);
  });

  it('names each word of a pair', () => {
    renderButtons([clip('fisken'), clip('fiske')], { fisken: 'https://media/fisken.wav' });
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['fisken', 'Word', 'fiske']);
  });
});
