import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AudioLines, BookA, ListChecks, Scale } from 'lucide-react';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FeatureRow } from '@/features/marketing/components/feature-row';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { PageHero } from '@/features/marketing/components/page-hero';
import { ProductShot } from '@/features/marketing/components/product-shot';
import { MARKETING_FLAGS } from '@/features/marketing/flags';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingMemory' });
  return pageMetadata(locale, MARKETING_ROUTES.memory, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * What is learnt is not lost (spec 20 §4.5), told as built: words and exercises come back in the
 * review queue, sounds in the pronunciation session. Grammar rules say «coming» until they are in
 * the learner's queue (`grammarReview`, plan 63 phase 7, OQ-154); the phone says «coming» until the
 * app is in the store. «Check» before handing in is named a rehearsal — it moves no review.
 */
export default async function MemoryPage() {
  const [t, tNav, tBlocks, user] = await Promise.all([
    getTranslations('MarketingMemory'),
    getTranslations('Marketing.nav'),
    getTranslations('Marketing.blocks'),
    getCurrentUserOrGuest(),
  ]);
  const actions = actionsForViewer(
    [{ label: t('hero.startFree'), href: SIGN_UP_PATHS.student, signUp: true }],
    user ? { roles: user.roles } : null,
    tNav('toDashboard'),
  );
  const soon = tBlocks('soon');

  return (
    <>
      <PageHero headline={t('hero.headline')} subline={t('hero.subline')} actions={actions} />

      <MarketingSection id="what" tone="tinted" heading={t('what.heading')}>
        <FeatureTileGrid columns={4}>
          <FeatureTile icon={BookA} title={t('what.wordsTitle')} body={t('what.wordsBody')} />
          <FeatureTile
            icon={ListChecks}
            title={t('what.exercisesTitle')}
            body={t('what.exercisesBody')}
          />
          <FeatureTile
            icon={AudioLines}
            title={t('what.soundsTitle')}
            body={t('what.soundsBody')}
          />
          {MARKETING_FLAGS.grammarReview ? (
            <FeatureTile icon={Scale} title={t('what.rulesTitle')} body={t('what.rulesBody')} />
          ) : (
            <FeatureTile
              icon={Scale}
              title={t('what.rulesTitle')}
              body={t('what.rulesBodySoon')}
              soon={soon}
            />
          )}
        </FeatureTileGrid>
      </MarketingSection>

      <MarketingSection id="day">
        <FeatureRow
          claim={t('day.claim')}
          body={t('day.body')}
          shot={<ProductShot shot="reviewQueueCard" caption={t('day.shotCaption')} />}
        />
      </MarketingSection>

      <MarketingSection id="sources" tone="tinted" heading={t('sources.heading')}>
        <FeatureTileGrid>
          <FeatureTile title={t('sources.exerciseTitle')} body={t('sources.exerciseBody')} />
          <FeatureTile title={t('sources.verdictTitle')} body={t('sources.verdictBody')} />
          <FeatureTile title={t('sources.sessionTitle')} body={t('sources.sessionBody')} />
        </FeatureTileGrid>
        <p className="mt-8 text-center text-sm font-medium text-(--ssz-text-secondary)">
          {t('sources.rehearsal')}
        </p>
      </MarketingSection>

      <MarketingSection id="phone">
        <FeatureRow
          reverse
          claim={t('phone.claim')}
          body={MARKETING_FLAGS.appPublished ? t('phone.body') : t('phone.bodySoon')}
          shot={<ProductShot shot="phoneLessonReview" caption={t('phone.shotCaption')} />}
        />
      </MarketingSection>

      <CtaBand headline={t('band.headline')} subline={t('band.subline')} actions={actions} />
    </>
  );
}
