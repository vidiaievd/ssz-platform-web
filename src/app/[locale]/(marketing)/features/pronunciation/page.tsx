import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { MarketingPageStub } from '@/features/marketing/components/marketing-page-stub';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingPronunciation' });
  return pageMetadata(locale, MARKETING_ROUTES.pronunciation, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

export default async function PronunciationPage() {
  const t = await getTranslations('MarketingPronunciation');
  return <MarketingPageStub headline={t('hero.headline')} subline={t('hero.subline')} />;
}
