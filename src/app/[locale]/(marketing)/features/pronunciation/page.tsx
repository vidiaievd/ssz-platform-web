import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AudioLines, Music, Timer } from 'lucide-react';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FaqList } from '@/features/marketing/components/faq-list';
import { FeatureRow } from '@/features/marketing/components/feature-row';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { PageHero } from '@/features/marketing/components/page-hero';
import { ProductShot } from '@/features/marketing/components/product-shot';
import { StepList } from '@/features/marketing/components/step-list';
import { PRONUNCIATION_FAQ, readFaq } from '@/features/marketing/faq';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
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

/**
 * The platform's main difference, told so that the visitor wants to try it (spec 20 §4.3): how a
 * session goes, what exactly it hears, the explanation in the learner's language and the model next
 * to their recording, the honest limits, three questions and «Try a session».
 */
export default async function PronunciationPage() {
  const [t, tNav, user, faq] = await Promise.all([
    getTranslations('MarketingPronunciation'),
    getTranslations('Marketing.nav'),
    getCurrentUserOrGuest(),
    readFaq(PRONUNCIATION_FAQ),
  ]);
  const actions = actionsForViewer(
    [{ label: t('hero.trySession'), href: SIGN_UP_PATHS.student, signUp: true }],
    user ? { roles: user.roles } : null,
    tNav('toDashboard'),
  );

  return (
    <>
      <PageHero
        headline={t('hero.headline')}
        subline={t('hero.subline')}
        actions={actions}
        note={user ? undefined : t('hero.note')}
        shot={<ProductShot shot="soundSessionStep" caption={t('hero.shotCaption')} priority />}
      />

      <MarketingSection id="session" tone="tinted" heading={t('session.heading')}>
        <StepList
          steps={[
            { title: t('session.diagnosticTitle'), body: t('session.diagnosticBody') },
            { title: t('session.drillTitle'), body: t('session.drillBody') },
            { title: t('session.takeTitle'), body: t('session.takeBody') },
            { title: t('session.returnTitle'), body: t('session.returnBody') },
          ]}
        />
        <p className="mt-10 text-center text-sm font-medium text-(--ssz-text-secondary)">
          {t('session.recordingNote')}
        </p>
      </MarketingSection>

      <MarketingSection id="hears" heading={t('hears.heading')}>
        <div className="flex flex-col gap-16 md:gap-24">
          <FeatureTileGrid>
            <FeatureTile
              icon={AudioLines}
              title={t('hears.soundsTitle')}
              body={t('hears.soundsBody')}
            />
            <FeatureTile icon={Timer} title={t('hears.lengthTitle')} body={t('hears.lengthBody')} />
            <FeatureTile icon={Music} title={t('hears.toneTitle')} body={t('hears.toneBody')} />
          </FeatureTileGrid>
          <FeatureRow
            headingLevel="h3"
            claim={t('hears.readAloudClaim')}
            body={t('hears.readAloudBody')}
            shot={<ProductShot shot="readAloudMarked" caption={t('hears.readAloudShot')} />}
          />
        </div>
      </MarketingSection>

      <MarketingSection id="explain" tone="tinted">
        <div className="flex flex-col gap-16 md:gap-24">
          <FeatureRow
            reverse
            claim={t('explain.claim')}
            body={
              <>
                <p>{t('explain.body')}</p>
                <p className="mt-3">{t('explain.commonError')}</p>
              </>
            }
            shot={<ProductShot shot="soundFeedbackCard" caption={t('explain.shotCaption')} />}
          />
          <FeatureRow claim={t('model.claim')} body={t('model.body')} />
        </div>
      </MarketingSection>

      <MarketingSection id="limits" heading={t('limits.heading')} width="text">
        <p className="text-center text-base leading-relaxed text-(--ssz-text-secondary) md:text-lg">
          {t('limits.body')}
        </p>
      </MarketingSection>

      <MarketingSection id="faq" tone="tinted" heading={t('faq.heading')}>
        <FaqList items={faq} />
      </MarketingSection>

      <CtaBand headline={t('band.headline')} subline={t('band.subline')} actions={actions} />
    </>
  );
}
