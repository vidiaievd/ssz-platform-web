import { redirect } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';

import { Logo } from '@/components/shared/brand/logo';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { AUTH_NAMESPACES, GLOBAL_NAMESPACES } from '@/lib/i18n/messages';
import { pickMessages } from '@/lib/i18n/pick-messages';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserOrGuest();
  if (user) {
    const locale = await getLocale();
    const isMgmt = user.roles.some((r) => r === 'school_admin' || r === 'tutor');
    redirect(`/${locale}${isMgmt ? '/school' : '/student'}`);
  }

  const [locale, messages] = await Promise.all([
    getLocale(),
    getMessages(),
  ]);

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={pickMessages(messages, [...GLOBAL_NAMESPACES, ...AUTH_NAMESPACES])}
    >
      <div className="flex min-h-screen flex-col bg-(--ssz-bg-base)">
        <header className="flex items-center justify-between px-4 py-3">
          <Logo />
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </div>
    </NextIntlClientProvider>
  );
}
