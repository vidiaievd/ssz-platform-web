import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
  BookOpen,
  CreditCard,
  Crown,
  Database,
  GraduationCap,
  KeyRound,
  Library,
  Presentation,
  UserCog,
  Users,
} from 'lucide-react';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer, type MarketingAction } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FeatureRow } from '@/features/marketing/components/feature-row';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { MoreLink } from '@/features/marketing/components/more-link';
import { PageHero } from '@/features/marketing/components/page-hero';
import { PlanCardRow } from '@/features/marketing/components/plan-card-row';
import { ProductShot } from '@/features/marketing/components/product-shot';
import { MARKETING_FLAGS } from '@/features/marketing/flags';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { CONTACT_PATH, MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import { readWorkspacePlans } from '@/features/marketing/workspace-plans';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingSchools' });
  return pageMetadata(locale, MARKETING_ROUTES.schools, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * For schools (spec 20 §5.2): the school's owner writes to us, or starts as a tutor. Creating a
 * school is off the open path (plan 97, Р7), so no button leads to the frozen form (OQ-152 (а)).
 * Ten blocks in the spec's order — the hero, the four roles, organisation, teaching, the picture,
 * AI in the school, data and access, what comes next, the plans («Start», «School», «Large school»,
 * the same cards as `/pricing`) and the closing band.
 *
 * Told as built: the review rules a school sets are its review deadline (school-wide or per course)
 * and the review time in a teacher's schedule — «AI first» is not on the «School» plan, so it is
 * not promised here. «What comes next» reads `schoolBilling` and `schoolPlatformCourses`: an item
 * whose flag is on leaves the block, and the block goes when both are on.
 */
export default async function ForSchoolsPage() {
  const [t, tNav, tBlocks, user, plans] = await Promise.all([
    getTranslations('MarketingSchools'),
    getTranslations('Marketing.nav'),
    getTranslations('Marketing.blocks'),
    getCurrentUserOrGuest(),
    readWorkspacePlans('school'),
  ]);
  const viewer = user ? { roles: user.roles } : null;
  const forViewer = (actions: readonly MarketingAction[]) =>
    actionsForViewer(actions, viewer, tNav('toDashboard'));
  const actions = forViewer([
    { label: t('hero.writeToUs'), href: CONTACT_PATH },
    { label: t('hero.startAsTutor'), href: SIGN_UP_PATHS.tutor, signUp: true },
  ]);
  const cards = plans.map((card) => ({
    ...card,
    action: card.action ? forViewer([card.action])[0] : undefined,
  }));

  const next = [
    ...(MARKETING_FLAGS.schoolBilling
      ? []
      : [{ icon: CreditCard, title: t('next.billingTitle'), body: t('next.billingBody') }]),
    ...(MARKETING_FLAGS.schoolPlatformCourses
      ? []
      : [{ icon: Library, title: t('next.coursesTitle'), body: t('next.coursesBody') }]),
  ];

  return (
    <>
      <PageHero
        headline={t('hero.headline')}
        subline={t('hero.subline')}
        actions={actions}
        note={t('hero.note')}
        shot={<ProductShot shot="groupSchedule" caption={t('hero.shotCaption')} priority />}
      />

      <MarketingSection id="roles" tone="tinted" heading={t('roles.heading')}>
        <FeatureTileGrid columns={4}>
          <FeatureTile icon={Crown} title={t('roles.ownerTitle')} body={t('roles.ownerBody')} />
          <FeatureTile icon={UserCog} title={t('roles.adminTitle')} body={t('roles.adminBody')} />
          <FeatureTile
            icon={Presentation}
            title={t('roles.teacherTitle')}
            body={t('roles.teacherBody')}
          />
          <FeatureTile
            icon={GraduationCap}
            title={t('roles.studentTitle')}
            body={t('roles.studentBody')}
          />
        </FeatureTileGrid>
      </MarketingSection>

      <MarketingSection id="system">
        <div className="flex flex-col gap-16 md:gap-24">
          <FeatureRow
            claim={t('organization.claim')}
            body={t('organization.body')}
            shot={<ProductShot shot="groupSchedule" caption={t('organization.shotCaption')} />}
          />
          <FeatureRow
            reverse
            claim={t('teaching.claim')}
            body={t('teaching.body')}
            shot={<ProductShot shot="reviewQueueAiDraft" caption={t('teaching.shotCaption')} />}
          />
          <FeatureRow
            claim={t('picture.claim')}
            body={t('picture.body')}
            shot={<ProductShot shot="groupProgress" caption={t('picture.shotCaption')} />}
          />
          <FeatureRow
            reverse
            claim={t('ai.claim')}
            body={
              <>
                <p>{t('ai.body')}</p>
                <p className="mt-3">{t('ai.draft')}</p>
              </>
            }
            shot={<ProductShot shot="schoolAiSettings" caption={t('ai.shotCaption')} />}
          />
        </div>
      </MarketingSection>

      <MarketingSection id="data" tone="tinted" heading={t('data.heading')}>
        <FeatureTileGrid columns={4}>
          <FeatureTile icon={Users} title={t('data.rolesTitle')} body={t('data.rolesBody')} />
          <FeatureTile icon={KeyRound} title={t('data.mfaTitle')} body={t('data.mfaBody')} />
          <FeatureTile
            icon={Database}
            title={t('data.deletionTitle')}
            body={t('data.deletionBody')}
          />
          <FeatureTile
            icon={BookOpen}
            title={t('data.coursesTitle')}
            body={t('data.coursesBody')}
          />
        </FeatureTileGrid>
      </MarketingSection>

      {next.length > 0 ? (
        <MarketingSection id="next" heading={t('next.heading')}>
          <div className="mx-auto max-w-4xl">
            <FeatureTileGrid columns={2}>
              {next.map((item) => (
                <FeatureTile
                  key={item.title}
                  icon={item.icon}
                  title={item.title}
                  body={item.body}
                  soon={tBlocks('soon')}
                />
              ))}
            </FeatureTileGrid>
          </div>
        </MarketingSection>
      ) : null}

      <MarketingSection
        id="plans"
        tone={next.length > 0 ? 'tinted' : 'plain'}
        heading={t('plans.heading')}
        lead={t('plans.lead')}
      >
        <PlanCardRow cards={cards} idScope="school" />
        <MoreLink href={`${MARKETING_ROUTES.pricing}?for=school`} label={t('plans.all')} />
      </MarketingSection>

      <CtaBand headline={t('band.headline')} subline={t('band.subline')} actions={actions} />
    </>
  );
}
