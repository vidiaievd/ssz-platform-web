import { getTranslations } from 'next-intl/server';

import { Logo, LogoMark } from '@/components/shared/brand/logo';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { Link } from '@/lib/i18n/navigation';

import { dashboardPathFor, MARKETING_ROUTES, SIGN_IN_PATH, SIGN_UP_PATHS } from '../routes';
import { MarketingMenu } from './marketing-menu';

/**
 * The site's header (spec 20 §2): logo · menu · language · theme · «Sign in» · «Start free». A
 * signed-in visitor sees «To my dashboard» instead of both. The main button stays in the bar on a
 * phone; everything else folds into the menu sheet.
 */
export async function MarketingNav() {
  const [t, user] = await Promise.all([
    getTranslations('Marketing.nav'),
    getCurrentUserOrGuest(),
  ]);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-(--ssz-bg-base)/95 backdrop-blur supports-[backdrop-filter]:bg-(--ssz-bg-base)/60">
      <div className="mx-auto flex h-14 max-w-screen-xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-8">
          <Link
            href={MARKETING_ROUTES.home}
            className="rounded-sm focus-visible:outline-none focus-visible:shadow-focus-primary"
          >
            {/* The name does not fit beside the button on the narrowest phones. */}
            <LogoMark className="h-7 min-[420px]:hidden" />
            <Logo className="hidden h-5 min-[420px]:block sm:h-6" />
          </Link>
          <MarketingMenu signedIn={user !== null} />
        </div>

        <div className="flex items-center gap-1">
          <div className="hidden items-center gap-1 sm:flex">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
          <div className="ml-1 flex items-center gap-2">
            {user ? (
              <Button variant="primary" size="sm" asChild>
                <Link href={dashboardPathFor(user.roles)}>{t('toDashboard')}</Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild className="hidden lg:inline-flex">
                  <Link href={SIGN_IN_PATH}>{t('signIn')}</Link>
                </Button>
                <Button variant="primary" size="sm" asChild>
                  <Link href={SIGN_UP_PATHS.student}>{t('startFree')}</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
