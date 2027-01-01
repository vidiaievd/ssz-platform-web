import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';

import { enMessages } from '@/lib/i18n/messages';
import { renderWithProviders } from '@/test/render';

const state = vi.hoisted(() => ({
  user: null as { roles: string[] } | null,
  flags: { appPublished: false, examTrack: false, schoolBilling: false, grammarReview: false },
}));

vi.mock('next-intl/server', () => ({
  getLocale: async () => 'en',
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

const { default: PricingPage } = await import('./page');

const render = async (tab?: string) =>
  renderWithProviders(
    await PricingPage({ searchParams: Promise.resolve(tab === undefined ? {} : { for: tab }) }),
  );

/** The plan names of the cards the visitor sees now (hidden panels and periods are left out). */
const visiblePlans = () =>
  screen
    .getAllByRole('article')
    .filter((card) => card.getAttribute('aria-labelledby')?.startsWith('plan-'))
    .map((card) => within(card).getByRole('heading', { level: 3 }).textContent);

beforeEach(() => {
  state.user = null;
  state.flags.examTrack = false;
  window.history.replaceState(null, '', '/pricing');
});

describe('PricingPage (spec 20 §4.6)', () => {
  it('opens on the learner’s tab with Free and Plus, a table, four notes and the payment questions', async () => {
    await render();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Simple plans. No asterisks.',
    );
    expect(screen.getByRole('tab', { name: 'Learners' })).toHaveAttribute('aria-selected', 'true');
    expect(visiblePlans()).toEqual(['Free', 'Plus']);
    expect(screen.getByRole('table', { name: 'Learner plans: what is included' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'What “fair use” means' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'When the audio hours run out' }),
    ).toBeInTheDocument();
    expect(screen.getByText('What is in Plus?')).toBeInTheDocument();
    expect(document.querySelectorAll('details')).toHaveLength(4);
  });

  it('never says «credit» or names a feature key', async () => {
    await render();
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/credit/i);
    expect(text).not.toMatch(/ai\.[a-z_]+/);
  });

  it('gives Free «Start free» and Plus «Write to us» while there is no online payment', async () => {
    await render();
    const free = screen.getByRole('article', { name: 'Free' });
    expect(within(free).getByRole('link', { name: 'Start free' })).toHaveAttribute(
      'href',
      '/register/student',
    );
    const plus = screen.getByRole('article', { name: 'Plus' });
    expect(within(plus).getByRole('link', { name: 'Write to us' })).toHaveAttribute(
      'href',
      '/about#contact',
    );
    expect(screen.getByText(/we switch Plus on by email: write to us/)).toBeInTheDocument();
  });

  it('reads the tab from the address', async () => {
    await render('school');
    expect(screen.getByRole('tab', { name: 'Schools' })).toHaveAttribute('aria-selected', 'true');
    expect(visiblePlans()).toEqual(['Start', 'School', 'Large school']);
    expect(screen.getByRole('link', { name: 'Start as a tutor' })).toHaveAttribute(
      'href',
      '/register/tutor',
    );
    expect(screen.getAllByRole('link', { name: 'Write to us' })).toHaveLength(2);
    expect(screen.queryByRole('radiogroup', { name: 'Billing period' })).toBeNull();
  });

  it('falls back to the learner’s tab on an unknown value', async () => {
    await render('teachers');
    expect(screen.getByRole('tab', { name: 'Learners' })).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps the chosen tab in the address, and drops it for the default one', async () => {
    const user = userEvent.setup();
    await render();
    await user.click(screen.getByRole('tab', { name: 'Tutors' }));
    expect(window.location.search).toBe('?for=tutor');
    expect(visiblePlans()).toEqual(['Start', 'Tutor']);
    expect(screen.getByRole('link', { name: 'Create a workspace' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Learners' }));
    expect(window.location.search).toBe('');
    expect(visiblePlans()).toEqual(['Free', 'Plus']);
  });

  it('moves between tabs with the arrow keys', async () => {
    const user = userEvent.setup();
    await render();
    screen.getByRole('tab', { name: 'Learners' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Tutors' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Tutors' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Schools' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Learners' })).toHaveFocus();
  });

  it('shows the yearly price of Plus when billed yearly', async () => {
    const user = userEvent.setup();
    await render();
    const monthly = screen.getByRole('article', { name: 'Plus' });
    expect(monthly).toHaveTextContent(/149/);
    expect(monthly).toHaveTextContent('a month');

    await user.click(screen.getByRole('radio', { name: 'Yearly' }));
    const yearly = screen.getByRole('article', { name: 'Plus' });
    expect(yearly).toHaveTextContent(/1,490/);
    expect(yearly).toHaveTextContent('a year');
    expect(yearly).toHaveTextContent('2 months free');
  });

  it('gives a signed-in visitor «To my dashboard» instead of sign-up buttons', async () => {
    state.user = { roles: ['student'] };
    await render();
    expect(screen.queryByRole('link', { name: 'Start free' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'To my dashboard' })).toHaveLength(2);
  });

  it('shows the Exam plan and its column only while the exam track is on', async () => {
    await render();
    expect(screen.queryByRole('columnheader', { name: /Exam/ })).toBeNull();

    state.flags.examTrack = true;
    document.body.innerHTML = '';
    await render();
    expect(visiblePlans()).toEqual(['Free', 'Plus', 'Exam']);
    expect(screen.getByRole('columnheader', { name: /Exam/ })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Mock exam' })).toBeInTheDocument();
  });
});
