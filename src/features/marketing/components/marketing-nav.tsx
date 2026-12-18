import { getTranslations } from 'next-intl/server';

import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { getCurrentUser } from '@/features/auth/api/get-current-user';
import { Link } from '@/lib/i18n/navigation';

import { dashboardPathFor, MARKETING_ROUTES, SIGN_IN_PATH, SIGN_UP_PATHS } from '../routes';
import { MarketingMenu } from './marketing-menu';

/**
 * The site's header (spec 20 §2): logo · menu · language · theme · «Sign in» · «Start free». A
 * signed-in visitor sees «To my dashboard» instead of both. The main button stays in the bar on a
 * phone; everything else folds into the menu sheet.
 */
export async function MarketingNav() {
  const [tCommon, t, user] = await Promise.all([
    getTranslations('Common'),
    getTranslations('Marketing.nav'),
    getCurrentUser(),
  ]);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-(--ssz-bg-base)/95 backdrop-blur supports-[backdrop-filter]:bg-(--ssz-bg-base)/60">
      <div className="mx-auto flex h-14 max-w-screen-xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-8">
          <Link
            href={MARKETING_ROUTES.home}
            className="text-sm font-semibold text-(--ssz-text-primary)"
          >
            {tCommon('appName')}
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
                <Button variant="ghost" size="sm" asChild className="hidden md:inline-flex">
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
