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
  it('draws the reference over the take, one arrow per syllable, under the syllables as written', () => {
    show({ labels: ['jen', 'te'], reference: ['down', 'up'], learner: ['level', 'up'] });
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['jen', 'te']);
    const [model, yours] = screen.getAllByRole('row').slice(1);
    expect(within(model!).getByRole('rowheader').textContent).toBe('As it should be');
    expect(model!.textContent).toContain('↘');
    expect(within(model!).getByText('down')).toBeTruthy();
    expect(within(yours!).getByRole('rowheader').textContent).toBe('As you said it');
    expect(within(yours!).getByText('level')).toBeTruthy();
  });

  it('numbers the syllables when the word was not split', () => {
    show({ labels: null, reference: ['down', 'down'], learner: ['up', 'up'] });
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Syllable 1', 'Syllable 2']);
  });
});
