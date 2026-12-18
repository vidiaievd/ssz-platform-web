'use client';

import { ChevronDown, Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Link } from '@/lib/i18n/navigation';

import { MARKETING_ROUTES, SIGN_IN_PATH } from '../routes';

const linkClass =
  'rounded-md px-1 py-1 transition-colors hover:text-(--ssz-text-primary) focus-visible:outline-none focus-visible:shadow-focus-primary';

type MenuLabel = 'pronunciation' | 'feedback' | 'memory' | 'featuresAll' | 'tutors' | 'schools';

const FEATURE_ITEMS: readonly { label: MenuLabel; href: string }[] = [
  { label: 'pronunciation', href: MARKETING_ROUTES.pronunciation },
  { label: 'feedback', href: MARKETING_ROUTES.feedback },
  { label: 'memory', href: MARKETING_ROUTES.memory },
];

const TEACHER_ITEMS: readonly { label: MenuLabel; href: string }[] = [
  { label: 'tutors', href: MARKETING_ROUTES.tutors },
  { label: 'schools', href: MARKETING_ROUTES.schools },
];

/**
 * The site's menu (spec 20 §2 «Меню»): on a wide screen two drop-downs and two links; on a phone a
 * sheet with the same items. The main button is not here — the header keeps it visible at every
 * width.
 */
export function MarketingMenu({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations('Marketing.nav');
  const [open, setOpen] = useState(false);
  const labels: Record<MenuLabel, string> = {
    pronunciation: t('pronunciation'),
    feedback: t('feedback'),
    memory: t('memory'),
    featuresAll: t('featuresAll'),
    tutors: t('tutors'),
    schools: t('schools'),
  };

  return (
    <>
      <nav
        aria-label={t('label')}
        className="hidden items-center gap-5 text-sm text-(--ssz-text-secondary) md:flex"
      >
        <DropdownMenu>
          <DropdownMenuTrigger className={`${linkClass} inline-flex items-center gap-1`}>
            {t('features')}
            <ChevronDown className="size-3.5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {FEATURE_ITEMS.map((item) => (
              <DropdownMenuItem key={item.href} asChild>
                <Link href={item.href}>{labels[item.label]}</Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={MARKETING_ROUTES.features}>{t('featuresAll')}</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Link href={MARKETING_ROUTES.catalogue} className={linkClass}>
          {t('courses')}
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger className={`${linkClass} inline-flex items-center gap-1`}>
            {t('forTeachers')}
            <ChevronDown className="size-3.5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {TEACHER_ITEMS.map((item) => (
              <DropdownMenuItem key={item.href} asChild>
                <Link href={item.href}>{labels[item.label]}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Link href={MARKETING_ROUTES.pricing} className={linkClass}>
          {t('pricing')}
        </Link>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label={t('openMenu')}>
            <Menu className="size-5" aria-hidden />
          </Button>
        </SheetTrigger>
        <SheetContent side="right" className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t('label')}</SheetTitle>
          </SheetHeader>
          <nav aria-label={t('label')} className="flex flex-col gap-6 px-4 pb-6 text-base">
            <MenuGroup title={t('features')}>
              {FEATURE_ITEMS.map((item) => (
                <SheetLink key={item.href} href={item.href} onNavigate={() => setOpen(false)}>
                  {labels[item.label]}
                </SheetLink>
              ))}
              <SheetLink href={MARKETING_ROUTES.features} onNavigate={() => setOpen(false)}>
                {t('featuresAll')}
              </SheetLink>
            </MenuGroup>
            <MenuGroup title={t('forTeachers')}>
              {TEACHER_ITEMS.map((item) => (
                <SheetLink key={item.href} href={item.href} onNavigate={() => setOpen(false)}>
                  {labels[item.label]}
                </SheetLink>
              ))}
            </MenuGroup>
            <div className="flex flex-col gap-1">
              <SheetLink href={MARKETING_ROUTES.catalogue} onNavigate={() => setOpen(false)}>
                {t('courses')}
              </SheetLink>
              <SheetLink href={MARKETING_ROUTES.pricing} onNavigate={() => setOpen(false)}>
                {t('pricing')}
              </SheetLink>
              {!signedIn && (
                <SheetLink href={SIGN_IN_PATH} onNavigate={() => setOpen(false)}>
                  {t('signIn')}
                </SheetLink>
              )}
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}

function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-semibold uppercase tracking-wider text-(--ssz-text-muted)">
        {title}
      </p>
      {children}
    </div>
  );
}

function SheetLink({
  href,
  onNavigate,
  children,
}: {
  href: string;
  onNavigate: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="rounded-md py-1.5 text-(--ssz-text-primary) transition-colors hover:text-primary focus-visible:outline-none focus-visible:shadow-focus-primary"
    >
      {children}
    </Link>
  );
}
