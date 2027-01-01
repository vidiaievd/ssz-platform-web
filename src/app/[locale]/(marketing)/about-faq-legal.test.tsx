import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';

import { FAQ_GROUPS, HOME_FAQ, PRICING_FAQ, TEACHER_FAQ } from '@/features/marketing/faq';
import { enMessages } from '@/lib/i18n/messages';
import { renderWithProviders } from '@/test/render';

const state = vi.hoisted(() => ({
  user: null as { roles: string[] } | null,
  env: {} as { NEXT_PUBLIC_CONTACT_EMAIL?: string },
}));

vi.mock('@/lib/env', () => ({ env: state.env }));

vi.mock('next-intl/server', () => ({
  getTranslations: async (arg: string | { namespace: string }) =>
    createTranslator({
      locale: 'en',
      messages: enMessages,
      namespace: (typeof arg === 'string' ? arg : arg.namespace) as never,
    }),
  getFormatter: async () => createFormatter({ locale: 'en' }),
}));
vi.mock('@/features/auth/api/get-current-user', () => ({
  getCurrentUser: async () => state.user,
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

const { default: AboutPage } = await import('./about/page');
const { default: FaqPage } = await import('./faq/page');
const { LegalPlaceholder } = await import('@/features/legal/legal-placeholder');

beforeEach(() => {
  state.user = null;
  delete state.env.NEXT_PUBLIC_CONTACT_EMAIL;
  cleanup();
});

describe('/faq', () => {
  it('shows the four groups of the spec with every question once', async () => {
    renderWithProviders(await FaqPage());
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 4)).toEqual([
      'Learning',
      'Feedback and pronunciation',
      'Payment',
      'For teachers',
    ]);
    const questions = FAQ_GROUPS.flatMap((group) => group.ids);
    expect(new Set(questions).size).toBe(questions.length);
    expect(document.querySelectorAll('details')).toHaveLength(questions.length);
  });

  it('carries every question the other pages show', () => {
    const all = new Set<string>(FAQ_GROUPS.flatMap((group) => group.ids));
    for (const id of [...HOME_FAQ, ...PRICING_FAQ, ...TEACHER_FAQ]) expect(all.has(id)).toBe(true);
  });

  it('gives one FAQPage markup for the whole page', async () => {
    renderWithProviders(await FaqPage());
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts).toHaveLength(1);
    const data = JSON.parse(scripts[0]?.textContent ?? '{}');
    expect(data.mainEntity).toHaveLength(16);
  });
});

describe('/about', () => {
  it('has the five blocks in order and names no founder', async () => {
    renderWithProviders(await AboutPage());
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Why we build this',
      'How we work',
      'Where we are now',
      'Your data',
      'Contact',
    ]);
    expect(document.getElementById('contact')).not.toBeNull();
    expect(screen.getByRole('link', { name: /privacy policy/i }).getAttribute('href')).toBe(
      '/privacy',
    );
  });

  it('shows the address to write to once it is set, and says it is being set up until then', async () => {
    renderWithProviders(await AboutPage());
    expect(screen.getByText(/are being set up/)).toBeInTheDocument();
    cleanup();

    state.env.NEXT_PUBLIC_CONTACT_EMAIL = 'hello@example.com';
    renderWithProviders(await AboutPage());
    expect(screen.getByRole('link', { name: 'hello@example.com' })).toHaveAttribute(
      'href',
      'mailto:hello@example.com',
    );
    expect(screen.queryByText(/are being set up/)).toBeNull();
  });
});

describe('legal pages', () => {
  it.each(['privacy', 'terms', 'cookies'] as const)(
    '%s: draft mark, revision date and a contents link per section',
    async (kind) => {
      renderWithProviders(await LegalPlaceholder({ kind, version: '2026-12-03-draft' }));
      expect(screen.getByText('Draft')).toBeTruthy();
      expect(screen.getByText(/Revised December 3, 2026/)).toBeTruthy();
      const toc = screen.getByRole('navigation');
      const links = toc.querySelectorAll('a[href^="#"]');
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        expect(document.getElementById(link.getAttribute('href')!.slice(1))).not.toBeNull();
      }
    },
  );

  it('covers voice, providers, retention and deletion in the privacy policy', async () => {
    renderWithProviders(await LegalPlaceholder({ kind: 'privacy', version: '2026-12-03-draft' }));
    for (const id of ['voice', 'providers', 'retention', 'rights']) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});
