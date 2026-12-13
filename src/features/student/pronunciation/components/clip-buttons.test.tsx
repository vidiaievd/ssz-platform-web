// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import messages from '../../../../../messages/en/Pronunciation.json';
import type { ReferenceClip } from '../types';
import { ClipButtons } from './clip-buttons';

const clip = (word: string): ReferenceClip => ({ word, url: `https://media/${word}.mp3`, mimeType: 'audio/mpeg' });

function renderButtons(clips: ReferenceClip[], wordClips: Record<string, string> = {}, extra: { framed?: boolean; slowAllowed?: boolean } = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
      <ClipButtons clips={clips} wordClips={wordClips} {...extra} />
    </NextIntlClientProvider>,
  );
}

describe('ClipButtons', () => {
  it('labels a single carrier frame «Listen», not by its word, beside «Word»', () => {
    renderButtons([clip('rød')], { rød: 'https://media/rød.wav' });
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['Listen', 'Word']);
  });

  it('a clip of the word alone has no «Word» beside it; «Slowly» slows the clip itself (plan 91, Ф5 / F1)', () => {
    renderButtons([clip('kino')], { kino: 'https://media/other.wav' }, { framed: false, slowAllowed: true });
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['Listen', 'Slowly']);
  });

  it('names each word of a pair', () => {
    renderButtons([clip('fisken'), clip('fiske')], { fisken: 'https://media/fisken.wav' });
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['fisken', 'Word', 'fiske']);
  });
});
