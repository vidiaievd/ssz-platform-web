import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { MarketingPageStub } from '@/features/marketing/components/marketing-page-stub';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingAbout' });
  return pageMetadata(locale, MARKETING_ROUTES.about, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

export default async function AboutPage() {
  const t = await getTranslations('MarketingAbout');
  return <MarketingPageStub headline={t('hero.headline')} subline={t('hero.subline')} />;
}
