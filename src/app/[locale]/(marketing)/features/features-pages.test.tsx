import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';

import { enMessages } from '@/lib/i18n/messages';
import { renderWithProviders } from '@/test/render';

const state = vi.hoisted(() => ({
  user: null as { roles: string[] } | null,
  flags: { appPublished: false, examTrack: false, schoolBilling: false, grammarReview: false },
}));

vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: 'en', messages: enMessages, namespace: namespace as never }),
}));
vi.mock('@/features/auth/api/get-current-user', () => ({
  getCurrentUser: async () => state.user,
}));
vi.mock('@/features/marketing/flags', () => ({ MARKETING_FLAGS: state.flags }));
vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const { default: FeaturesPage } = await import('./page');
const { default: PronunciationPage } = await import('./pronunciation/page');
const { default: FeedbackPage } = await import('./feedback/page');
const { default: MemoryPage } = await import('./memory/page');

const bandHeadings = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

beforeEach(() => {
  state.user = null;
  Object.assign(state.flags, { appPublished: false, grammarReview: false });
});

describe('FeaturesPage (spec 20 §4.2)', () => {
  it('draws the learner’s and the teacher’s six tiles, the facts and the band', async () => {
    renderWithProviders(await FeaturesPage());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('What the platform does');
    expect(bandHeadings()).toEqual([
      'For the learner',
      'For the teacher',
      'Under the hood, briefly',
      'Start with the first lesson',
    ]);
    expect(within(document.getElementById('learner')!).getAllByRole('article')).toHaveLength(6);
    expect(within(document.getElementById('teacher')!).getAllByRole('article')).toHaveLength(6);
    expect(screen.getByRole('heading', { name: '20 kinds of exercises' })).toBeInTheDocument();
  });

  it('leads three learner tiles to their own pages', async () => {
    renderWithProviders(await FeaturesPage());
    expect(screen.getByRole('link', { name: /More about pronunciation/ })).toHaveAttribute(
      'href',
      '/features/pronunciation',
    );
    expect(screen.getByRole('link', { name: /More about feedback/ })).toHaveAttribute(
      'href',
      '/features/feedback',
    );
    expect(screen.getByRole('link', { name: /More about review/ })).toHaveAttribute(
      'href',
      '/features/memory',
    );
  });

  it('says «coming» on the phone tile until the app is published', async () => {
    renderWithProviders(await FeaturesPage());
    const learner = document.getElementById('learner')!;
    expect(within(learner).getByText('Coming soon')).toBeInTheDocument();

    state.flags.appPublished = true;
    cleanup();
    renderWithProviders(await FeaturesPage());
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
  });

  it('gives a signed-in visitor «To my dashboard» and keeps «For teachers»', async () => {
    state.user = { roles: ['student'] };
    renderWithProviders(await FeaturesPage());
    expect(screen.queryByRole('link', { name: 'Start free' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'To my dashboard' })).toHaveLength(2);
    for (const link of screen.getAllByRole('link', { name: 'For teachers' }))
      expect(link).toHaveAttribute('href', '/for-tutors');
  });
});

describe('PronunciationPage (spec 20 §4.3)', () => {
  it('draws the blocks in the order of the spec, with three questions', async () => {
    renderWithProviders(await PronunciationPage());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Pronunciation, reviewed sound by sound',
    );
    expect(bandHeadings()).toEqual([
      'How a session works',
      'What exactly it hears',
      'Explained in your language',
      'A model next to your recording',
      'Honest about the limits',
      'Questions',
      'Try one session',
    ]);
    expect(
      screen.getByText('Your recording is deleted as soon as it has been assessed.'),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('details')).toHaveLength(3);
    expect(screen.getByText('Do I need a microphone?')).toBeInTheDocument();
  });

  it('sends a visitor to sign-up with «Try a session», a signed-in one to the dashboard', async () => {
    renderWithProviders(await PronunciationPage());
    const tries = screen.getAllByRole('link', { name: 'Try a session' });
    expect(tries).toHaveLength(2);
    for (const link of tries) expect(link).toHaveAttribute('href', '/register/student');

    state.user = { roles: ['student'] };
    cleanup();
    renderWithProviders(await PronunciationPage());
    expect(screen.queryByRole('link', { name: 'Try a session' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'To my dashboard' })).toHaveLength(2);
  });
});

describe('FeedbackPage (spec 20 §4.4)', () => {
  it('draws the learner’s three rows, the teacher’s queue and what is checked how', async () => {
    renderWithProviders(await FeedbackPage());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'A review of every answer — before you hand in and after',
    );
    expect(bandHeadings()).toEqual([
      'For the learner',
      'For the teacher',
      'What is checked, and how',
      'Check your first answer',
    ]);
    expect(
      screen.getByText(
        'The review is done by AI. It helps you see the mistake; it does not replace an examiner.',
      ),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/credit/i);
  });
});

describe('MemoryPage (spec 20 §4.5)', () => {
  it('says «coming» about grammar rules until they are in the learner’s review', async () => {
    renderWithProviders(await MemoryPage());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A mistake is not lost');
    expect(bandHeadings()).toEqual([
      'What comes back',
      'How the day is chosen',
      'Where a mistake comes from',
      'On the phone',
      'Start with the first lesson',
    ]);
    const rules = screen.getByRole('heading', { name: 'Grammar rules' }).closest('article')!;
    expect(within(rules).getByText('Coming soon')).toBeInTheDocument();
    expect(
      screen.queryByText('A mistake in an exercise brings the rule back in review.'),
    ).not.toBeInTheDocument();

    state.flags.grammarReview = true;
    cleanup();
    renderWithProviders(await MemoryPage());
    expect(
      screen.getByText('A mistake in an exercise brings the rule back in review.'),
    ).toBeInTheDocument();
  });

  it('names «Check» before handing in a rehearsal that moves no review', async () => {
    renderWithProviders(await MemoryPage());
    expect(
      screen.getByText(
        '«Check» before handing in is a rehearsal: it does not move your review. What you hand in counts.',
      ),
    ).toBeInTheDocument();
  });
});
