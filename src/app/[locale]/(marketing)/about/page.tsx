import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { JsonLd } from '@/features/marketing/components/json-ld';
import { PageHero } from '@/features/marketing/components/page-hero';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { organizationData } from '@/features/marketing/structured-data';
import { MARKETING_ROUTES } from '@/features/marketing/routes';
import { Link } from '@/lib/i18n/navigation';
import { env } from '@/lib/env';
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

/**
 * About (spec 20 §4.7): why, how we work, where we are, the data, contact. No founder's name or
 * biography until the owner decides otherwise; the stage is told plainly. The contact block is the
 * target of «Write to us» (`CONTACT_PATH`): the address as text, so it can be copied as well as
 * clicked. It comes from `NEXT_PUBLIC_CONTACT_EMAIL`; unset — the block says it is being set up (L8).
 */
export default async function AboutPage() {
  const email = env.NEXT_PUBLIC_CONTACT_EMAIL;
  const [t, tCommon] = await Promise.all([
    getTranslations('MarketingAbout'),
    getTranslations('Common'),
  ]);
  return (
    <>
      <JsonLd data={organizationData(tCommon('appName'), t('meta.description'))} />
      <PageHero headline={t('hero.headline')} subline={t('hero.subline')} actions={[]} />

      <MarketingSection id="why" tone="tinted" heading={t('why.heading')} width="text">
        <div className="space-y-4 text-base leading-relaxed text-(--ssz-text-secondary) md:text-lg">
          <p>{t('why.p1')}</p>
          <p>{t('why.p2')}</p>
        </div>
      </MarketingSection>

      <MarketingSection id="principles" heading={t('principles.heading')}>
        <FeatureTileGrid columns={3}>
          <FeatureTile title={t('principles.languageTitle')} body={t('principles.languageBody')} />
          <FeatureTile title={t('principles.showTitle')} body={t('principles.showBody')} />
          <FeatureTile title={t('principles.honestTitle')} body={t('principles.honestBody')} />
        </FeatureTileGrid>
      </MarketingSection>

      <MarketingSection id="now" tone="tinted" heading={t('now.heading')} lead={t('now.lead')}>
        <FeatureTileGrid columns={2}>
          <FeatureTile title={t('now.nowTitle')} body={t('now.nowBody')} />
          <FeatureTile title={t('now.nextTitle')} body={t('now.nextBody')} />
        </FeatureTileGrid>
      </MarketingSection>

      <MarketingSection id="data" heading={t('data.heading')} width="text">
        <p className="text-base leading-relaxed text-(--ssz-text-secondary) md:text-lg">
          {t('data.body')}
        </p>
        <p className="mt-4">
          <Link
            href={MARKETING_ROUTES.privacy}
            className="rounded font-medium text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:shadow-focus-primary"
          >
            {t('data.link')}
          </Link>
        </p>
      </MarketingSection>

      <MarketingSection id="contact" tone="tinted" heading={t('contact.heading')} width="text">
        <p className="text-base leading-relaxed text-(--ssz-text-secondary) md:text-lg">
          {email ? t('contact.write') : t('contact.body')}
        </p>
        {email ? (
          <p className="mt-4">
            <a
              href={`mailto:${email}`}
              className="rounded font-medium break-all text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:shadow-focus-primary"
            >
              {email}
            </a>
          </p>
        ) : null}
      </MarketingSection>
    </>
  );
}
