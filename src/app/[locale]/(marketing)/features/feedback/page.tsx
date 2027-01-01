import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FileText, Zap } from 'lucide-react';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer, type MarketingAction } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FeatureRow } from '@/features/marketing/components/feature-row';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { PageHero } from '@/features/marketing/components/page-hero';
import { ProductShot } from '@/features/marketing/components/product-shot';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingFeedback' });
  return pageMetadata(locale, MARKETING_ROUTES.feedback, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * Who checks the work and how, for the learner and for the teacher (spec 20 §4.4): «Check» before
 * handing in, the assistant and the self-check against a model; the teacher's review queue with an
 * AI draft; what is checked by the key and what by review, with the honesty line about AI.
 */
export default async function FeedbackPage() {
  const [t, tNav, user] = await Promise.all([
    getTranslations('MarketingFeedback'),
    getTranslations('Marketing.nav'),
    getCurrentUserOrGuest(),
  ]);
  const actions = actionsForViewer(
    [
      { label: t('hero.startFree'), href: SIGN_UP_PATHS.student, signUp: true },
      { label: t('hero.forTeachers'), href: MARKETING_ROUTES.tutors },
    ] satisfies MarketingAction[],
    user ? { roles: user.roles } : null,
    tNav('toDashboard'),
  );

  return (
    <>
      <PageHero headline={t('hero.headline')} subline={t('hero.subline')} actions={actions} />

      <MarketingSection id="learner" tone="tinted" heading={t('learner.heading')}>
        <div className="flex flex-col gap-16 md:gap-24">
          <FeatureRow
            headingLevel="h3"
            claim={t('check.claim')}
            body={
              <>
                <p>{t('check.body')}</p>
                <p className="mt-3 text-sm text-(--ssz-text-muted)">{t('check.rehearsal')}</p>
              </>
            }
            shot={<ProductShot shot="precheckAnswer" caption={t('check.shotCaption')} />}
          />
          <FeatureRow
            headingLevel="h3"
            reverse
            claim={t('assistant.claim')}
            body={t('assistant.body')}
            shot={<ProductShot shot="assistantAnswer" caption={t('assistant.shotCaption')} />}
          />
          <FeatureRow
            headingLevel="h3"
            claim={t('selfCheck.claim')}
            body={
              <>
                <p>{t('selfCheck.body')}</p>
                <p className="mt-3">{t('selfCheck.advisory')}</p>
              </>
            }
            shot={<ProductShot shot="selfCheckModel" caption={t('selfCheck.shotCaption')} />}
          />
        </div>
      </MarketingSection>

      <MarketingSection id="teacher" heading={t('teacher.heading')}>
        <FeatureRow
          headingLevel="h3"
          reverse
          claim={t('teacher.claim')}
          body={t('teacher.body')}
          shot={<ProductShot shot="reviewQueueAiDraft" caption={t('teacher.shotCaption')} />}
        />
      </MarketingSection>

      <MarketingSection id="kinds" tone="tinted" heading={t('kinds.heading')}>
        <div className="mx-auto max-w-4xl">
          <FeatureTileGrid columns={2}>
            <FeatureTile icon={Zap} title={t('kinds.instantTitle')} body={t('kinds.instantBody')} />
            <FeatureTile
              icon={FileText}
              title={t('kinds.reviewTitle')}
              body={t('kinds.reviewBody')}
            />
          </FeatureTileGrid>
          <p className="mt-8 text-center text-sm font-medium text-(--ssz-text-secondary)">
            {t('kinds.honesty')}
          </p>
        </div>
      </MarketingSection>

      <CtaBand
        headline={t('band.headline')}
        subline={user ? undefined : t('band.subline')}
        actions={actions}
      />
    </>
  );
}
