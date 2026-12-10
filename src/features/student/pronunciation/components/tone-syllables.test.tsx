// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import messages from '../../../../../messages/en/Pronunciation.json';
import type { ToneSyllables } from '../types';
import { ToneSyllablesChart } from './tone-syllables';

const show = (syllables: ToneSyllables) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ Pronunciation: messages }}>
      <ToneSyllablesChart syllables={syllables} />
    </NextIntlClientProvider>,
  );

describe('ToneSyllablesChart (plan 91, П-25)', () => {
  it('draws the reference over the take, the step arrow only, under the syllables as written (OQ-148)', () => {
    show({ labels: ['jen', 'te'], reference: ['down', 'down'], learner: ['level', 'up'] });
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['jen', 'te']);
    const [model, yours] = screen.getAllByRole('row').slice(1);
    expect(within(model!).getByRole('rowheader').textContent).toBe('As it should be');
    expect(model!.textContent).toContain('↘');
    expect(within(model!).getAllByText('down')).toHaveLength(1);
    expect(within(yours!).getByRole('rowheader').textContent).toBe('As you said it');
    // The slope inside the stressed vowel is not drawn: «level» is only the first arrow's.
    expect(within(yours!).queryByText('level')).toBeNull();
    expect(within(yours!).getByText('up')).toBeTruthy();
  });

  it('numbers the syllables when the word was not split', () => {
    show({ labels: null, reference: ['down', 'down'], learner: ['up', 'up'] });
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Syllable 1', 'Syllable 2']);
  });
});
