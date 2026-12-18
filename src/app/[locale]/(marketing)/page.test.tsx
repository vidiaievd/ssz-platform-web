import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';

import { enMessages } from '@/lib/i18n/messages';
import { renderWithProviders } from '@/test/render';

import type { MarketingCourse } from '@/features/marketing/components/course-card-grid';

const state = vi.hoisted(() => ({
  user: null as { roles: string[] } | null,
  courses: [] as MarketingCourse[],
}));

vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: 'en', messages: enMessages, namespace: namespace as never }),
}));
vi.mock('@/features/auth/api/get-current-user', () => ({
  getCurrentUser: async () => state.user,
}));
vi.mock('@/features/marketing/components/course-cards', () => ({
  readPublicCourses: async () => state.courses,
}));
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

const { default: HomePage } = await import('./page');

const COURSE: MarketingCourse = {
  id: '6f1c1b5e-0000-4000-8000-000000000001',
  slug: 'norsk-pa-jobb-it',
  title: 'Norsk på jobb — IT',
  targetLanguage: 'nb',
  difficultyLevel: 'B1',
};

async function renderHome() {
  renderWithProviders(await HomePage());
}

const bandHeadings = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

describe('HomePage (spec 20 §4.1)', () => {
  beforeEach(() => {
    state.user = null;
    state.courses = [COURSE];
  });

  it('draws the nine blocks in the order of the spec', async () => {
    await renderHome();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Norwegian for the exam and for work — with every mistake explained',
    );
    expect(bandHeadings()).toEqual([
      'How it works',
      'Three things we do differently',
      'Courses',
      'Who the platform is for',
      'Plans',
      'Questions and answers',
      'The first lesson is free',
    ]);
    expect(
      screen.getByText('The first lessons of every course are free. No card.'),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('details')).toHaveLength(6);
  });

  it('leaves the course band out, heading and all, when the catalogue gives nothing', async () => {
    state.courses = [];
    await renderHome();
    expect(bandHeadings()).not.toContain('Courses');
    expect(screen.queryByRole('link', { name: 'All courses' })).not.toBeInTheDocument();
    expect(bandHeadings()).toContain('Who the platform is for');
  });

  it('sends a visitor to sign-up and to the teachers’ pages', async () => {
    await renderHome();
    const starts = screen.getAllByRole('link', { name: /Start free/ });
    expect(starts.length).toBeGreaterThanOrEqual(3);
    for (const link of starts) expect(link).toHaveAttribute('href', '/register/student');
    expect(screen.getByRole('link', { name: /For tutors/ })).toHaveAttribute('href', '/for-tutors');
    expect(screen.getByRole('link', { name: /For schools/ })).toHaveAttribute(
      'href',
      '/for-schools',
    );
  });

  it('gives a signed-in visitor «To my dashboard» wherever a block offers sign-up', async () => {
    state.user = { roles: ['student'] };
    await renderHome();
    expect(screen.queryByRole('link', { name: /Start free/ })).not.toBeInTheDocument();
    const dashboard = screen.getAllByRole('link', { name: /To my dashboard/ });
    expect(dashboard).toHaveLength(3);
    for (const link of dashboard) expect(link).toHaveAttribute('href', '/student/dashboard');
    expect(screen.getByRole('link', { name: 'See the courses' })).toHaveAttribute(
      'href',
      '/catalogue',
    );
    expect(
      screen.queryByText('The first lessons of every course are free. No card.'),
    ).not.toBeInTheDocument();
  });

  it('shows two plans with prices from pricing.ts and no buy button', async () => {
    await renderHome();
    const plans = document.getElementById('plans')!;
    const cards = within(plans).getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[1]!).getByText('kr 149')).toBeInTheDocument();
    expect(within(plans).queryByRole('button')).not.toBeInTheDocument();
    expect(plans.textContent).not.toMatch(/credit/i);
  });
});
