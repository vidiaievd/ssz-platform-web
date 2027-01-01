import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ClipboardCheck, MessagesSquare, SpellCheck } from 'lucide-react';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer, type MarketingAction } from '@/features/marketing/actions';
import { BeforeAfter } from '@/features/marketing/components/before-after';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FaqList } from '@/features/marketing/components/faq-list';
import { FeatureRow } from '@/features/marketing/components/feature-row';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { MoreLink } from '@/features/marketing/components/more-link';
import { PageHero } from '@/features/marketing/components/page-hero';
import { PlanCardRow } from '@/features/marketing/components/plan-card-row';
import { ProductShot } from '@/features/marketing/components/product-shot';
import { StepList } from '@/features/marketing/components/step-list';
import { MARKETING_FACTS } from '@/features/marketing/facts';
import { readFaq, TEACHER_FAQ } from '@/features/marketing/faq';
import { MARKETING_FLAGS } from '@/features/marketing/flags';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import { readWorkspacePlans } from '@/features/marketing/workspace-plans';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingTutors' });
  return pageMetadata(locale, MARKETING_ROUTES.tutors, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * For tutors (spec 20 §5.1): the tutor creates a workspace. Nine blocks in the spec's order — the
 * hero, «sound familiar?», a week, materials, between lessons, AI under the tutor's control, the
 * plans («Start» and «Tutor», the same cards as `/pricing`), the «For teachers» questions and the
 * closing band.
 *
 * Told as built: no word about paying for lessons, invoices or finding students — the product has
 * none of them. Grammar rules in the learner's review and the phone app say «coming» while their
 * flags are off; «Check» before hand-in is the tutor's to switch on, so the week says so.
 */
export default async function ForTutorsPage() {
  const [t, tNav, user, faq, plans] = await Promise.all([
    getTranslations('MarketingTutors'),
    getTranslations('Marketing.nav'),
    getCurrentUserOrGuest(),
    readFaq(TEACHER_FAQ),
    readWorkspacePlans('tutor'),
  ]);
  const viewer = user ? { roles: user.roles } : null;
  const forViewer = (actions: readonly MarketingAction[]) =>
    actionsForViewer(actions, viewer, tNav('toDashboard'));
  const actions = forViewer([
    { label: t('hero.createWorkspace'), href: SIGN_UP_PATHS.tutor, signUp: true },
  ]);
  const cards = plans.map((card) => ({
    ...card,
    action: card.action ? forViewer([card.action])[0] : undefined,
  }));

  return (
    <>
      <PageHero
        headline={t('hero.headline')}
        subline={t('hero.subline')}
        actions={actions}
        note={user ? undefined : t('hero.note')}
        shot={<ProductShot shot="reviewQueueAiDraft" caption={t('hero.shotCaption')} priority />}
      />

      <MarketingSection id="familiar" tone="tinted" heading={t('familiar.heading')}>
        <BeforeAfter
          pairs={[
            { before: t('familiar.homeworkBefore'), after: t('familiar.homeworkAfter') },
            { before: t('familiar.lastTimeBefore'), after: t('familiar.lastTimeAfter') },
            { before: t('familiar.scheduleBefore'), after: t('familiar.scheduleAfter') },
            { before: t('familiar.materialsBefore'), after: t('familiar.materialsAfter') },
          ]}
        />
      </MarketingSection>

      <MarketingSection id="week" heading={t('week.heading')}>
        <StepList
          steps={[
            { title: t('week.assignTitle'), body: t('week.assignBody') },
            { title: t('week.doTitle'), body: t('week.doBody') },
            { title: t('week.reviewTitle'), body: t('week.reviewBody') },
            { title: t('week.seeTitle'), body: t('week.seeBody') },
          ]}
        />
        <div className="mx-auto mt-14 max-w-4xl">
          <ProductShot shot="groupSchedule" caption={t('week.shotCaption')} />
        </div>
      </MarketingSection>

      <MarketingSection id="materials" tone="tinted">
        <FeatureRow
          claim={t('materials.claim')}
          body={t('materials.body', { types: MARKETING_FACTS.exerciseTypes })}
          shot={<ProductShot shot="exerciseBuilder" caption={t('materials.shotCaption')} />}
        />
      </MarketingSection>

      <MarketingSection id="between">
        <FeatureRow
          reverse
          claim={t('between.claim')}
          body={
            <>
              <p>{t('between.body')}</p>
              <p className="mt-3">
                {MARKETING_FLAGS.appPublished ? t('between.app') : t('between.appSoon')}
              </p>
              {MARKETING_FLAGS.grammarReview ? null : (
                <p className="mt-3 text-sm text-(--ssz-text-muted)">{t('between.rulesSoon')}</p>
              )}
            </>
          }
          shot={<ProductShot shot="groupProgress" caption={t('between.shotCaption')} />}
        />
      </MarketingSection>

      <MarketingSection id="ai" tone="tinted" heading={t('ai.heading')} lead={t('ai.lead')}>
        <FeatureTileGrid columns={3}>
          <FeatureTile icon={SpellCheck} title={t('ai.checkTitle')} body={t('ai.checkBody')} />
          <FeatureTile
            icon={MessagesSquare}
            title={t('ai.assistantTitle')}
            body={t('ai.assistantBody')}
          />
          <FeatureTile
            icon={ClipboardCheck}
            title={t('ai.decisionTitle')}
            body={t('ai.decisionBody')}
          />
        </FeatureTileGrid>
      </MarketingSection>

      <MarketingSection id="plans" heading={t('plans.heading')} lead={t('plans.lead')}>
        <PlanCardRow cards={cards} idScope="tutor" />
        <MoreLink href={`${MARKETING_ROUTES.pricing}?for=tutor`} label={t('plans.all')} />
      </MarketingSection>

      <MarketingSection id="faq" tone="tinted" heading={t('faq.heading')}>
        <FaqList items={faq} />
        <MoreLink href={MARKETING_ROUTES.faq} label={t('faq.all')} />
      </MarketingSection>

      <CtaBand
        headline={t('band.headline')}
        subline={user ? undefined : t('band.subline')}
        actions={actions}
      />
    </>
  );
}
