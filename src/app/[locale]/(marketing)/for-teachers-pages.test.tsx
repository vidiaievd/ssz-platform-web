import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';

import { enMessages } from '@/lib/i18n/messages';
import { renderWithProviders } from '@/test/render';

const state = vi.hoisted(() => ({
  user: null as { roles: string[] } | null,
  flags: {
    appPublished: false,
    examTrack: false,
    schoolBilling: false,
    grammarReview: false,
    schoolPlatformCourses: false,
  },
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

const { default: ForTutorsPage } = await import('./for-tutors/page');
const { default: ForSchoolsPage } = await import('./for-schools/page');

const bandHeadings = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

/** Words the product has nothing behind (spec 20 §5.1, §7; messaging §10). */
const NOT_BUILT = /invoice|lesson payment|pay for lessons|find(ing)? students|credit/i;

beforeEach(() => {
  state.user = null;
  Object.assign(state.flags, {
    appPublished: false,
    grammarReview: false,
    schoolBilling: false,
    schoolPlatformCourses: false,
  });
});

describe('ForTutorsPage (spec 20 §5.1)', () => {
  it('draws the blocks in the order of the spec', async () => {
    renderWithProviders(await ForTutorsPage());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Your students, homework and review — in one place',
    );
    expect(bandHeadings()).toEqual([
      'Sound familiar?',
      'What a week looks like',
      'A course is built once',
      'Learners keep working between lessons',
      'AI under your control',
      'Plans',
      'Questions',
      'Create your workspace',
    ]);
    expect(within(document.getElementById('familiar')!).getAllByRole('listitem')).toHaveLength(4);
    expect(within(document.getElementById('week')!).getAllByRole('listitem')).toHaveLength(4);
    expect(within(document.getElementById('ai')!).getAllByRole('article')).toHaveLength(3);
  });

  it('shows Start and Tutor with the buttons of the pricing page', async () => {
    renderWithProviders(await ForTutorsPage());
    const plans = document.getElementById('plans')!;
    expect(within(plans).getAllByRole('article')).toHaveLength(2);
    expect(within(plans).getByRole('link', { name: 'Create a workspace' })).toHaveAttribute(
      'href',
      '/register/tutor',
    );
    expect(within(plans).getByRole('link', { name: 'Write to us' })).toHaveAttribute(
      'href',
      '/about#contact',
    );
    expect(within(plans).getByRole('link', { name: /All plans for tutors/ })).toHaveAttribute(
      'href',
      '/pricing?for=tutor',
    );
  });

  it('asks the four «For teachers» questions with the seats from the plans', async () => {
    renderWithProviders(await ForTutorsPage());
    expect(document.querySelectorAll('details')).toHaveLength(4);
    expect(screen.getByText('Can I teach my own students?')).toBeInTheDocument();
    expect(
      screen.getByText(/Start takes up to 5 students, Tutor up to 30 students/),
    ).toBeInTheDocument();
    expect(screen.getByText(/20 kinds of exercises, a draft/)).toBeInTheDocument();
  });

  it('says nothing about lesson payments, invoices or finding students', async () => {
    renderWithProviders(await ForTutorsPage());
    expect(document.body.textContent).not.toMatch(NOT_BUILT);
  });

  it('says «coming» about the app and about rules in review while they are not built', async () => {
    renderWithProviders(await ForTutorsPage());
    const between = document.getElementById('between')!;
    expect(within(between).getByText(/the phone app is coming soon/)).toBeInTheDocument();
    expect(within(between).getByText(/Grammar rules .* are coming soon/)).toBeInTheDocument();

    Object.assign(state.flags, { appPublished: true, grammarReview: true });
    cleanup();
    renderWithProviders(await ForTutorsPage());
    expect(screen.queryByText(/coming soon/)).not.toBeInTheDocument();
    expect(screen.getByText(/in the phone app — offline too/)).toBeInTheDocument();
  });

  it('gives a signed-in visitor «To my dashboard» in place of every sign-up', async () => {
    state.user = { roles: ['tutor'] };
    renderWithProviders(await ForTutorsPage());
    expect(screen.queryByRole('link', { name: 'Create a workspace' })).not.toBeInTheDocument();
    const dashboard = screen.getAllByRole('link', { name: 'To my dashboard' });
    // Hero, Start card and band.
    expect(dashboard).toHaveLength(3);
    for (const link of dashboard) expect(link).toHaveAttribute('href', '/school');
    expect(screen.getByRole('link', { name: 'Write to us' })).toBeInTheDocument();
    expect(screen.queryByText('Early access is free.')).not.toBeInTheDocument();
  });
});

describe('ForSchoolsPage (spec 20 §5.2)', () => {
  it('draws the blocks in the order of the spec', async () => {
    renderWithProviders(await ForSchoolsPage());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'A language school without spreadsheets and chats',
    );
    expect(bandHeadings()).toEqual([
      'Who it is for in a school',
      'Groups, students and the schedule — in one system',
      'Your own courses and your own review rules',
      'See where a group is falling behind',
      'You switch AI on — and decide what it costs',
      'Data and access',
      'What comes next',
      'Plans',
      'Tell us about your school',
    ]);
    expect(within(document.getElementById('roles')!).getAllByRole('article')).toHaveLength(4);
    expect(within(document.getElementById('data')!).getAllByRole('article')).toHaveLength(4);
  });

  it('leads with «Write to us» and offers «Start as a tutor» — never a school form', async () => {
    renderWithProviders(await ForSchoolsPage());
    const hero = screen.getByRole('heading', { level: 1 }).closest('section')!;
    const links = within(hero).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Write to us', '/about#contact'],
      ['Start as a tutor', '/register/tutor'],
    ]);
    for (const link of screen.getAllByRole('link'))
      expect(link.getAttribute('href')).not.toMatch(/register\/school|step=org/);
  });

  it('shows Start, School and Large school', async () => {
    renderWithProviders(await ForSchoolsPage());
    const plans = document.getElementById('plans')!;
    expect(within(plans).getAllByRole('article')).toHaveLength(3);
    expect(within(plans).getByRole('link', { name: /All plans for schools/ })).toHaveAttribute(
      'href',
      '/pricing?for=school',
    );
  });

  it('marks paying on the site and the platform courses «coming», each by its flag', async () => {
    renderWithProviders(await ForSchoolsPage());
    const next = document.getElementById('next')!;
    expect(within(next).getAllByRole('article')).toHaveLength(2);
    expect(within(next).getAllByText('Coming soon')).toHaveLength(2);

    state.flags.schoolBilling = true;
    cleanup();
    renderWithProviders(await ForSchoolsPage());
    expect(within(document.getElementById('next')!).getAllByRole('article')).toHaveLength(1);

    state.flags.schoolPlatformCourses = true;
    cleanup();
    renderWithProviders(await ForSchoolsPage());
    expect(document.getElementById('next')).toBeNull();
  });

  it('keeps «Write to us» for a signed-in visitor and swaps «Start as a tutor»', async () => {
    state.user = { roles: ['school_admin'] };
    renderWithProviders(await ForSchoolsPage());
    expect(screen.queryByRole('link', { name: 'Start as a tutor' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'To my dashboard' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Write to us' }).length).toBeGreaterThan(0);
  });

  it('says nothing about invoices or credits', async () => {
    renderWithProviders(await ForSchoolsPage());
    expect(document.body.textContent).not.toMatch(NOT_BUILT);
  });
});
