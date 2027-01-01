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
        { target: 'Послухайте ще раз.', translation: null, startMs: null, endMs: null },
        { target: '[audio:m1]', translation: null, startMs: null, endMs: null },
        { target: 'Ingrid sover.', translation: null, startMs: null, endMs: null },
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

  it('offers the translation of every line at once; an open one stays till its button is pressed', () => {
    page();
    expect(screen.getAllByRole('button', { name: /^Translation: / })).toHaveLength(3);
    expect(screen.queryByText('Добре!')).not.toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Translation: Bra!' });
    fireEvent.click(button);
    expect(screen.getByText('Добре!')).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Play line: Bra?' }));
    expect(screen.getByText('Добре!')).toBeInTheDocument();

    fireEvent.click(button);
    expect(screen.queryByText('Добре!')).not.toBeInTheDocument();
  });

  it('has no ▷ on a line without its time', () => {
    page();
    expect(screen.queryByRole('button', { name: 'Play line: Ja.' })).not.toBeInTheDocument();
  });

  it('parts the task from the dialogue, and sets only the remark in italics', () => {
    page();
    const divider = screen.getByTestId('wave-divider');
    const task = screen.getByText('Послухайте ще раз.');
    const remark = screen.getByText('Ingrid sover.');
    expect(task.compareDocumentPosition(divider)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(divider.compareDocumentPosition(remark)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(remark.closest('.italic')).not.toBeNull();
    expect(task.closest('.italic')).toBeNull();
  });
});
