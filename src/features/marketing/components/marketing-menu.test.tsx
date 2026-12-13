import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/render';

import { MarketingMenu } from './marketing-menu';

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

describe('MarketingMenu', () => {
  it('opens the features drop-down with the three pages and the overview', async () => {
    renderWithProviders(<MarketingMenu signedIn={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Features' }));
    const menu = await screen.findByRole('menu');
    const links = within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.getAttribute('href'));
    expect(links).toEqual([
      '/features/pronunciation',
      '/features/feedback',
      '/features/memory',
      '/features',
    ]);
  });

  it('links courses and pricing directly', () => {
    renderWithProviders(<MarketingMenu signedIn={false} />);
    expect(screen.getByRole('link', { name: 'Courses' })).toHaveAttribute('href', '/catalogue');
    expect(screen.getByRole('link', { name: 'Pricing' })).toHaveAttribute('href', '/pricing');
  });

  it('offers sign-in in the phone sheet only to a visitor who is not signed in', async () => {
    const { unmount } = renderWithProviders(<MarketingMenu signedIn={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(
      within(await screen.findByRole('dialog')).getByRole('link', { name: 'Sign in' }),
    ).toHaveAttribute('href', '/login');
    unmount();

    renderWithProviders(<MarketingMenu signedIn />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(
      within(await screen.findByRole('dialog')).queryByRole('link', { name: 'Sign in' }),
    ).toBeNull();
  });
});
