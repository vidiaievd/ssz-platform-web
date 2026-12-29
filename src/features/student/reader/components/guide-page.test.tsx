import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

const useLesson = vi.fn();
const useBestLessonVariant = vi.fn();
const useLessonParagraphs = vi.fn();

vi.mock('@/features/content', async () => ({
  ...(await vi.importActual<typeof import('@/features/content')>('@/features/content')),
  useLesson: (id: string) => useLesson(id),
  useBestLessonVariant: (...args: unknown[]) => useBestLessonVariant(...args),
  useLessonParagraphs: (...args: unknown[]) => useLessonParagraphs(...args),
}));
vi.mock('@/features/profile', () => ({
  useMyStudentProfile: () => ({ isLoading: false, data: { nativeLanguage: 'uk' } }),
}));
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

const { GuidePage } = await import('./guide-page');

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <GuidePage lessonId="g1" unitPosition={1} courseTitle="Følelser" cefrLevel="B1" />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  useLesson.mockReturnValue({ data: { id: 'g1', title: 'Situasjonen' }, refetch: vi.fn() });
  useBestLessonVariant.mockReturnValue({
    data: { id: 'v1', displayTitle: 'День 1', estimatedReadingMinutes: 2 },
    refetch: vi.fn(),
  });
  useLessonParagraphs.mockReturnValue({
    data: [
      { target: '**Список слів.** 13 слів.', translation: null },
      { target: 'Потім діалог.', translation: null },
    ],
    refetch: vi.fn(),
  });
});

describe('GuidePage', () => {
  it('shows the explanation under its own label, not as reading', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'День 1' })).toBeInTheDocument();
    expect(screen.getByText(/Explanation/)).toBeInTheDocument();
    expect(screen.queryByText(/Reading/)).not.toBeInTheDocument();
    expect(screen.getByText('Список слів.').tagName).toBe('STRONG');
  });

  it('offers no reading tools and no words to look up', () => {
    renderPage();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('says there is nothing to read when the lesson has no variant', () => {
    useBestLessonVariant.mockReturnValue({ data: undefined, refetch: vi.fn() });
    useLessonParagraphs.mockReturnValue({ data: undefined, refetch: vi.fn() });
    renderPage();
    expect(screen.queryByRole('heading', { name: 'День 1' })).not.toBeInTheDocument();
  });
});
