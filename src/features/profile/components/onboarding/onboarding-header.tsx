'use client';

import { useTranslations } from 'next-intl';
import { LogOut } from 'lucide-react';

import { LogoutButton } from '@/features/auth/components/logout-button';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';

/** The onboarding pages' bar: brand, interface language, theme and a way out. */
export function OnboardingHeader() {
  const tUser = useTranslations('UserMenu');
  return (
    <header className="flex items-center justify-between px-4 py-3 border-b border-(--ssz-border-base)">
      <span className="text-sm font-semibold text-(--ssz-text-primary) md:hidden">Voxamica</span>
      <span className="hidden md:block text-sm font-semibold text-(--ssz-text-primary) mx-auto">Voxamica</span>
      <div className="flex items-center gap-1 md:absolute md:right-4 md:top-3">
        <LanguageSwitcher />
        <ThemeToggle />
        <LogoutButton variant="ghost" size="icon" aria-label={tUser('signOut')}>
          <LogOut className="size-4" />
        </LogoutButton>
      </div>
    </header>
  );
}
