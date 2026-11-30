import { renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import ruLearning from '../../../../messages/ru/Learning.json';

import { usePosLabel } from './use-pos-label';

// Plan 91, finding 1.8-12: the word card's badge printed the tag («NOUN») in every language.
describe('usePosLabel', () => {
  it('names the tag in the reader’s language', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider locale="ru" messages={{ ...enMessages, Learning: ruLearning }}>
        {children}
      </NextIntlClientProvider>
    );
    const { result } = renderHook(() => usePosLabel(), { wrapper });
    expect(result.current('noun')).toBe('Существительное');
    expect(result.current('adj')).toBe('Прилагательное');
    expect(result.current('other')).toBe('Слово');
  });
});
