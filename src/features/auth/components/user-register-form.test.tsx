import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import ruAuth from '../../../../messages/ru/Auth.json';

import { UserRegisterForm } from './user-register-form';

const replace = vi.fn();
const registerAction = vi.fn();

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace }),
}));

vi.mock('../actions/register', () => ({
  registerAction: (...args: unknown[]) => registerAction(...args),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));

function renderForm(props: Partial<React.ComponentProps<typeof UserRegisterForm>> = {}, locale: 'en' | 'ru' = 'en') {
  const messages = locale === 'ru' ? { ...enMessages, Auth: ruAuth } : enMessages;
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <UserRegisterForm role="student" {...props} />
    </NextIntlClientProvider>,
  );
}

async function fillValid() {
  await userEvent.type(document.getElementById('email')!, 'live-97@example.test');
  await userEvent.type(document.getElementById('password')!, '!Password1234');
}

describe('UserRegisterForm', () => {
  beforeEach(() => {
    replace.mockReset();
    registerAction.mockReset();
  });

  // Plan 91, finding 1.8-3: the Radix checkbox was bound with register(), its value never reached the form.
  it('sends the form once both boxes are ticked and goes to the code screen', async () => {
    registerAction.mockResolvedValue({ ok: true, value: { userId: 'u', email: 'live-97@example.test' } });
    renderForm();
    await fillValid();
    await userEvent.click(document.getElementById('acceptedTerms')!);
    await userEvent.click(document.getElementById('ageConfirmed')!);
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(registerAction).toHaveBeenCalledTimes(1));
    expect(registerAction.mock.calls[0]?.[0]).toMatchObject({
      email: 'live-97@example.test',
      acceptedTerms: true,
      ageConfirmed: true,
      role: 'student',
    });
    expect(replace).toHaveBeenCalledWith('/verify-email?sent=1');
  });

  it('carries where to land after the code', async () => {
    registerAction.mockResolvedValue({ ok: true, value: { userId: 'u', email: 'e' } });
    renderForm({ next: '/s/nordick?registered=true' });
    await fillValid();
    await userEvent.click(document.getElementById('acceptedTerms')!);
    await userEvent.click(document.getElementById('ageConfirmed')!);
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/verify-email?sent=1&next=%2Fs%2Fnordick%3Fregistered%3Dtrue'),
    );
  });

  it('refuses without the age confirmation, in the reader’s language', async () => {
    renderForm({}, 'ru');
    await fillValid();
    await userEvent.click(document.getElementById('acceptedTerms')!);
    await userEvent.click(screen.getByRole('button', { name: ruAuth.Register.submit }));

    expect(await screen.findByText(ruAuth.Validation.ageRequired)).toBeInTheDocument();
    expect(registerAction).not.toHaveBeenCalled();
  });

  it('asks the password once and can show it', async () => {
    renderForm();
    const password = document.getElementById('password') as HTMLInputElement;
    expect(document.getElementById('passwordConfirm')).toBeNull();
    expect(password.type).toBe('password');
    await userEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(password.type).toBe('text');
  });

  it('links the terms and the privacy policy', () => {
    renderForm();
    expect(screen.getByRole('link', { name: /terms of use/i })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: /privacy policy/i })).toHaveAttribute('href', '/privacy');
  });

  it('says a weak password in the reader’s language', async () => {
    renderForm({}, 'ru');
    await userEvent.type(document.getElementById('password')!, 'short');
    await userEvent.click(screen.getByRole('button', { name: ruAuth.Register.submit }));

    expect(await screen.findByText('Не меньше 12 символов')).toBeInTheDocument();
  });
});
