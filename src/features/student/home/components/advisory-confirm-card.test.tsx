import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import type { MySubmission } from '@/features/student/submissions/types';

const push = vi.fn();
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push }),
}));

import { AdvisoryConfirmCard, waitingForConfirmation } from './advisory-confirm-card';

function row(over: Partial<MySubmission>): MySubmission {
  return {
    id: 'att-1',
    exerciseId: 'ex-1',
    exerciseType: 'translate_to_target',
    targetLanguage: 'nb',
    exerciseTitle: 'Familien',
    course: null,
    lesson: null,
    containerId: null,
    submittedAt: '2026-12-06T10:00:00Z',
    status: 'self',
    attemptNo: 1,
    expectedResponseBy: null,
    decision: null,
    reader: 'ai',
    provisional: null,
    aiFirst: false,
    canResubmit: false,
    selfRating: null,
    advisory: { status: 'ready', suggestedRating: 'GOOD' },
    ...over,
  };
}

function mount(items: MySubmission[], nextCursor: string | null = null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      expect(url).toBe('/api/student/submissions?status=self');
      return new Response(JSON.stringify({ summary: null, items, nextCursor }), { status: 200 });
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <AdvisoryConfirmCard />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('waitingForConfirmation', () => {
  it('only unrated self work with a ready suggestion', () => {
    const items = [
      row({ id: 'a' }),
      row({ id: 'b', selfRating: 'HARD' }),
      row({ id: 'c', advisory: { status: 'pending', suggestedRating: null } }),
      row({ id: 'd', advisory: null }),
      row({ id: 'e', status: 'pending' }),
    ];
    expect(waitingForConfirmation(items).map((i) => i.id)).toEqual(['a']);
  });
});

describe('AdvisoryConfirmCard (plan 91, 1.8-91)', () => {
  it('names the works waiting and leads to them', async () => {
    mount([
      row({ id: 'a', exerciseId: 'ex-a', exerciseTitle: 'Familien' }),
      row({ id: 'b', exerciseId: 'ex-b', exerciseTitle: null }),
    ]);
    expect(await screen.findByText('Checked by AI — confirm the rating')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Familien' }).getAttribute('href')).toBe(
      '/student/exercises/ex-a',
    );
    expect(screen.getByRole('link', { name: 'Untitled work' })).toBeTruthy();
  });

  it('a list with more pages counts as «at least»', async () => {
    mount([row({})], 'cursor-2');
    expect(await screen.findByText('1+')).toBeTruthy();
  });

  it('nothing waiting: nothing drawn', async () => {
    const { container } = mount([row({ selfRating: 'GOOD' })]);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });
});
