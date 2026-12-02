import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enMessages } from '@/lib/i18n/messages';
import ruAuth from '../../../../messages/ru/Auth.json';

import { EnrollmentRegisterForm } from './register-form';

const push = vi.fn();
const studentRegisterAction = vi.fn();

vi.mock('@/lib/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push, replace: vi.fn() }),
}));

vi.mock('../actions/register', () => ({
  studentRegisterAction: (...args: unknown[]) => studentRegisterAction(...args),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderForm(locale: 'en' | 'ru' = 'en') {
  const messages = locale === 'ru' ? { ...enMessages, Auth: ruAuth } : enMessages;
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <EnrollmentRegisterForm intent={{ kind: 'explore' }} />
    </NextIntlClientProvider>,
  );
}

async function fillValid() {
  await userEvent.type(screen.getByLabelText(/email|почта/i), 'live-91-a@example.test');
  await userEvent.type(document.getElementById('password')!, '!Password1234');
  await userEvent.type(document.getElementById('passwordConfirm')!, '!Password1234');
}

describe('EnrollmentRegisterForm', () => {
  beforeEach(() => {
    push.mockReset();
    studentRegisterAction.mockReset();
  });

  // Plan 91, finding 1.8-3: the Radix checkbox was bound with register(), its value never reached the form.
  it('sends the form once the terms checkbox is ticked', async () => {
    studentRegisterAction.mockResolvedValue({ ok: true, value: { redirectTo: '/verify-email' } });
    renderForm();
    await fillValid();
    await userEvent.click(document.getElementById('acceptedTerms')!);
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(studentRegisterAction).toHaveBeenCalledTimes(1));
    expect(studentRegisterAction.mock.calls[0]?.[0]).toMatchObject({
      email: 'live-91-a@example.test',
      acceptedTerms: true,
    });
    expect(push).toHaveBeenCalledWith('/verify-email');
  });

  it('refuses without the terms, in the reader’s language', async () => {
    renderForm('ru');
    await fillValid();
    await userEvent.click(screen.getByRole('button', { name: ruAuth.Register.submit }));

    expect(await screen.findByText('Нужно принять условия')).toBeInTheDocument();
    expect(screen.getByText('Дата рождения')).toBeInTheDocument();
    expect(studentRegisterAction).not.toHaveBeenCalled();
  });

  it('says a weak password and a mismatch in the reader’s language', async () => {
    renderForm('ru');
    await userEvent.type(document.getElementById('password')!, 'short');
    await userEvent.type(document.getElementById('passwordConfirm')!, 'other');
    await userEvent.click(screen.getByRole('button', { name: ruAuth.Register.submit }));

    expect(await screen.findByText('Не меньше 8 символов')).toBeInTheDocument();
    expect(screen.queryByText(/At least/)).not.toBeInTheDocument();
  });
});
