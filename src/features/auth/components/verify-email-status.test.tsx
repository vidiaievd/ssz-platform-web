import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

import { VerifyEmailStatus } from './verify-email-status';

const replace = vi.fn();
const verifyEmailConfirmAction = vi.fn();

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace }),
}));
vi.mock('../actions/verify-email', () => ({
  verifyEmailConfirmAction: (...args: unknown[]) => verifyEmailConfirmAction(...args),
}));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));

function renderStatus(props: Partial<React.ComponentProps<typeof VerifyEmailStatus>> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <VerifyEmailStatus token="link-token" {...props} />
    </NextIntlClientProvider>,
  );
}

describe('VerifyEmailStatus — the link from the letter', () => {
  beforeEach(() => {
    replace.mockReset();
    verifyEmailConfirmAction.mockReset();
    localStorage.clear();
  });

  it('takes a web registration into the cabinet', async () => {
    verifyEmailConfirmAction.mockResolvedValue({ ok: true, value: { roles: ['student'] } });
    renderStatus();
    await waitFor(() => expect(replace).toHaveBeenCalled());
  });

  it('sends a learner who registered in the app back to the app (plan 97, §3)', async () => {
    verifyEmailConfirmAction.mockResolvedValue({ ok: true, value: { roles: ['student'], acceptedInviteRedirect: null } });
    renderStatus({ fromApp: true });

    expect(await screen.findByText('Go back to the Voxamica app and sign in with your password.')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Continue in the browser' })).toBeInTheDocument();
  });

  it('says the same when the address was confirmed already', async () => {
    verifyEmailConfirmAction.mockResolvedValue({ ok: true, value: { signInRequired: true } });
    renderStatus({ fromApp: true });

    expect(
      await screen.findByText('The address is already confirmed. Go back to the Voxamica app and sign in with your password.'),
    ).toBeInTheDocument();
  });
});
