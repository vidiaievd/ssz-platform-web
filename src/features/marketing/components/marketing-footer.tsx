import { getTranslations } from 'next-intl/server';

import { Logo } from '@/components/shared/brand/logo';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Link } from '@/lib/i18n/navigation';

import { CONTACT_PATH, MARKETING_ROUTES } from '../routes';

type FooterLabel =
  | 'features'
  | 'courses'
  | 'pricing'
  | 'tutors'
  | 'schools'
  | 'about'
  | 'faq'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'cookies';

type FooterColumn = {
  title: 'product' | 'teachers' | 'project' | 'legal';
  links: readonly { label: FooterLabel; href: string }[];
};

/** Four columns of spec 20 §2 «Подвал». */
const COLUMNS: readonly FooterColumn[] = [
  {
    title: 'product',
    links: [
      { label: 'features', href: MARKETING_ROUTES.features },
      { label: 'courses', href: MARKETING_ROUTES.catalogue },
      { label: 'pricing', href: MARKETING_ROUTES.pricing },
    ],
  },
  {
    title: 'teachers',
    links: [
      { label: 'tutors', href: MARKETING_ROUTES.tutors },
      { label: 'schools', href: MARKETING_ROUTES.schools },
    ],
  },
  {
    title: 'project',
    links: [
      { label: 'about', href: MARKETING_ROUTES.about },
      { label: 'faq', href: MARKETING_ROUTES.faq },
      { label: 'contact', href: CONTACT_PATH },
    ],
  },
  {
    title: 'legal',
    links: [
      { label: 'privacy', href: MARKETING_ROUTES.privacy },
      { label: 'terms', href: MARKETING_ROUTES.terms },
      { label: 'cookies', href: MARKETING_ROUTES.cookies },
    ],
  },
];

export async function MarketingFooter() {
  const [tCommon, t] = await Promise.all([
    getTranslations('Common'),
    getTranslations('Marketing.footer'),
  ]);
  const appName = tCommon('appName');
  const year = new Date().getFullYear();
  // Explicit keys, never template strings (spec 20 §6; next-intl's types choke on them).
  const titles: Record<FooterColumn['title'], string> = {
    product: t('columns.product'),
    teachers: t('columns.teachers'),
    project: t('columns.project'),
    legal: t('columns.legal'),
  };
  const labels: Record<FooterLabel, string> = {
    features: t('links.features'),
    courses: t('links.courses'),
    pricing: t('links.pricing'),
    tutors: t('links.tutors'),
    schools: t('links.schools'),
    about: t('links.about'),
    faq: t('links.faq'),
    contact: t('links.contact'),
    privacy: t('links.privacy'),
    terms: t('links.terms'),
    cookies: t('links.cookies'),
  };

  return (
    <footer className="border-t border-border bg-subtle">
      <div className="mx-auto max-w-screen-xl px-4 py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link
              href={MARKETING_ROUTES.home}
              className="inline-block rounded-sm focus-visible:outline-none focus-visible:shadow-focus-primary"
            >
              <Logo />
            </Link>
            <p className="mt-3 max-w-xs text-sm text-(--ssz-text-secondary)">{t('tagline')}</p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-labelledby={`footer-${column.title}`}>
              <h2
                id={`footer-${column.title}`}
                className="text-xs font-semibold uppercase tracking-wider text-(--ssz-text-muted)"
              >
                {titles[column.title]}
              </h2>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="rounded-sm text-(--ssz-text-secondary) transition-colors hover:text-(--ssz-text-primary) focus-visible:outline-none focus-visible:shadow-focus-primary"
                    >
                      {labels[link.label]}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-sm text-(--ssz-text-muted) sm:flex-row sm:items-center sm:justify-between">
          <p>{t('copyright', { year, appName })}</p>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </div>
    </footer>
  );
}
