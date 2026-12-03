import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';

import { CheckEmailScreen } from './check-email-screen';

const replace = vi.fn();
const verifyEmailCodeAction = vi.fn();
const resendVerificationAction = vi.fn();

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace }),
}));
vi.mock('../actions/verify-email', () => ({
  verifyEmailCodeAction: (...args: unknown[]) => verifyEmailCodeAction(...args),
  resendVerificationAction: (...args: unknown[]) => resendVerificationAction(...args),
}));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));

function renderScreen(props: React.ComponentProps<typeof CheckEmailScreen> = { email: 'olena@example.test' }) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <CheckEmailScreen {...props} />
    </NextIntlClientProvider>,
  );
}

function pasteCode(code: string) {
  const first = screen.getByLabelText('Code digit 1');
  fireEvent.paste(first, { clipboardData: { getData: () => code } });
}

describe('CheckEmailScreen', () => {
  beforeEach(() => {
    replace.mockReset();
    verifyEmailCodeAction.mockReset();
    resendVerificationAction.mockReset();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('a pasted code fills the cells and opens the session', async () => {
    verifyEmailCodeAction.mockResolvedValue({ ok: true, value: { kind: 'session', roles: ['student'] } });
    renderScreen();
    pasteCode('123 456');

    await waitFor(() => expect(verifyEmailCodeAction).toHaveBeenCalledWith({ code: '123456', email: undefined }));
    expect(replace).toHaveBeenCalledWith('/school');
    expect(screen.getByText('olena@example.test')).toBeInTheDocument();
  });

  it('goes where the registration asked to land', async () => {
    verifyEmailCodeAction.mockResolvedValue({ ok: true, value: { kind: 'session', roles: ['student'] } });
    renderScreen({ email: 'olena@example.test', next: '/s/nordick?registered=true' });
    pasteCode('123456');

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/s/nordick?registered=true'));
  });

  it('a wrong code says how many tries are left and clears the cells', async () => {
    verifyEmailCodeAction.mockResolvedValue({ ok: true, value: { kind: 'invalid', attemptsLeft: 2 } });
    renderScreen();
    pasteCode('000000');

    expect(await screen.findByText('Wrong code. 2 tries left.')).toBeInTheDocument();
    expect((screen.getByLabelText('Code digit 1') as HTMLInputElement).value).toBe('');
    expect(replace).not.toHaveBeenCalled();
  });

  it('a burnt code asks for a new letter', async () => {
    verifyEmailCodeAction.mockResolvedValue({ ok: true, value: { kind: 'expired' } });
    renderScreen();
    pasteCode('000000');

    expect(await screen.findByText(/no longer works/)).toBeInTheDocument();
  });

  it('typing digit by digit moves along and submits on the sixth', async () => {
    verifyEmailCodeAction.mockResolvedValue({ ok: true, value: { kind: 'expired' } });
    renderScreen();
    await userEvent.click(screen.getByLabelText('Code digit 1'));
    await userEvent.keyboard('654321');

    await waitFor(() => expect(verifyEmailCodeAction).toHaveBeenCalledWith({ code: '654321', email: undefined }));
  });

  it('right after registration the resend button waits its minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    resendVerificationAction.mockResolvedValue({ ok: true, value: undefined });
    renderScreen({ email: 'olena@example.test', justSent: true });

    const button = screen.getByRole('button', { name: /send again in 60 s/i });
    expect(button).toBeDisabled();
    // One second per act: each tick re-renders and arms the next one.
    for (let i = 0; i < 60; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Send the letter again' }));

    await waitFor(() => expect(resendVerificationAction).toHaveBeenCalledWith(undefined));
  });

  it('without a remembered address asks for it and sends it along', async () => {
    verifyEmailCodeAction.mockResolvedValue({ ok: true, value: { kind: 'expired' } });
    renderScreen({});
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Email'), 'olena@example.test');
    pasteCode('123456');

    await waitFor(() =>
      expect(verifyEmailCodeAction).toHaveBeenCalledWith({ code: '123456', email: 'olena@example.test' }),
    );
  });
});
