import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import content from '../../../../../messages/en/Content.json';
import learning from '../../../../../messages/en/Learning.json';

const play = vi.fn();
const stop = vi.fn();
let waveKey: string | null = null;

vi.mock('@/features/student/pronunciation-trainer', () => ({
  useWavePlayer: () => ({ key: waveKey, loading: false, position: 0, play, stop }),
}));
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock('@/features/profile', () => ({
  useMyStudentProfile: () => ({ data: { nativeLanguage: 'uk' }, isLoading: false }),
}));
vi.mock('@/features/media', () => ({
  useMediaAsset: () => ({ data: { url: 'blob:dialogue' } }),
}));
vi.mock('@/features/content', () => ({
  useUnitVocabularyItems: () => ({ data: [] }),
  useLessonReader: () => ({
    isLoading: false,
    isError: false,
    data: {
      variantId: 'v1',
      title: 'Fredag kveld',
      displayTitle: null,
      bodyMarkdown: '[audio:m1]',
      glossary: [],
      paragraphs: [
        { target: '**Ingrid:** Bra!', translation: 'Добре!', startMs: 0, endMs: 1000 },
        { target: '**Sara:** Bra?', translation: 'Добре?', startMs: 1050, endMs: 2000 },
        { target: '**Ingrid:** Ja.', translation: 'Так.', startMs: null, endMs: null },
      ],
    },
  }),
}));

const { DialoguePage } = await import('./dialogue-page');

const page = () =>
  render(
    <NextIntlClientProvider locale="en" messages={{ Content: content, Learning: learning }}>
      <DialoguePage
        lessonId="d1"
        targetLanguage="nb"
        unitPosition={1}
        courseTitle="Følelser"
        cefrLevel="B1"
      />
    </NextIntlClientProvider>,
  );

describe('DialoguePage', () => {
  beforeEach(() => {
    play.mockReset();
    waveKey = null;
  });

  it('plays only the line asked for, never into the next one', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'Play line: Bra!' }));
    expect(play).toHaveBeenCalledWith(
      expect.objectContaining({ fromMs: 0, toMs: 1050, url: 'blob:dialogue' }),
    );
  });

  it('offers a translation only for the line played, and for a line without its time', () => {
    page();
    // The untimed line's translation is there from the start.
    expect(screen.getAllByRole('button', { name: 'Translation' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Play line: Bra!' }));
    expect(screen.getAllByRole('button', { name: 'Translation' })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Translation' })[0]!);
    expect(screen.getByText('Добре!')).toBeInTheDocument();
  });
});
