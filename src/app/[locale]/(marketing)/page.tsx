import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, GraduationCap, School, UserRound } from 'lucide-react';

import { getCurrentUser } from '@/features/auth/api/get-current-user';
import { actionsForViewer, type MarketingViewer } from '@/features/marketing/actions';
import { AudienceCard } from '@/features/marketing/components/audience-card';
import { CourseCardGrid } from '@/features/marketing/components/course-card-grid';
import { readPublicCourses } from '@/features/marketing/components/course-cards';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FactStrip } from '@/features/marketing/components/fact-strip';
import { FaqList } from '@/features/marketing/components/faq-list';
import { FeatureRow } from '@/features/marketing/components/feature-row';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { PageHero } from '@/features/marketing/components/page-hero';
import { PlanCard } from '@/features/marketing/components/plan-card';
import { ProductShot } from '@/features/marketing/components/product-shot';
import { StepList } from '@/features/marketing/components/step-list';
import { MARKETING_FACTS } from '@/features/marketing/facts';
import { HOME_FAQ, readFaq } from '@/features/marketing/faq';
import { MARKETING_FLAGS } from '@/features/marketing/flags';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { PRICES_PRELIMINARY } from '@/features/marketing/pricing';
import { MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';
import { Link } from '@/lib/i18n/navigation';

type Props = { params: Promise<{ locale: Locale }> };

/** Courses the home page shows; the rest are a click away in the catalogue. */
const HOME_COURSE_LIMIT = 3;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingHome' });
  return pageMetadata(locale, MARKETING_ROUTES.home, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * The home page (spec 20 §4.1): what the platform is and how it differs, on one screen; the
 * learner goes to sign-up, the teacher to their own page. Nine blocks in the spec's order. The
 * course block goes, heading and all, when the catalogue fails or is empty; a signed-in visitor
 * gets «To my dashboard» wherever a block offers sign-up.
 */
export default async function HomePage() {
  const [t, tNav, user, courses, faq] = await Promise.all([
    getTranslations('MarketingHome'),
    getTranslations('Marketing.nav'),
    getCurrentUser(),
    readPublicCourses(HOME_COURSE_LIMIT),
    readFaq(HOME_FAQ),
  ]);
  const viewer: MarketingViewer = user ? { roles: user.roles } : null;
  const forViewer = (actions: Parameters<typeof actionsForViewer>[0]) =>
    actionsForViewer(actions, viewer, tNav('toDashboard'));
  const startFree = { label: t('hero.startFree'), href: SIGN_UP_PATHS.student, signUp: true };
  const learnerAction = forViewer([
    { label: t('audiences.learnerLink'), href: SIGN_UP_PATHS.student, signUp: true },
  ])[0]!;

  // Bands 2–8 alternate plain and tinted surfaces; the alternation is counted over the bands that
  // are drawn, so a missing course block never leaves two tinted bands side by side.
  const bands: { key: string; render: (tone: 'plain' | 'tinted') => ReactNode }[] = [
    {
      key: 'facts',
      render: (tone) => (
        <MarketingSection key="facts" tone={tone} className="md:py-14">
          <FactStrip
            facts={[
              {
                value: String(MARKETING_FACTS.explanationLanguages),
                label: t('facts.languagesLabel'),
              },
              { value: String(MARKETING_FACTS.exerciseTypes), label: t('facts.exercisesLabel') },
              {
                value: t('facts.offlineValue'),
                label: MARKETING_FLAGS.appPublished
                  ? t('facts.offlineLabel')
                  : t('facts.offlineLabelSoon'),
              },
              { value: MARKETING_FACTS.courseLevels, label: t('facts.professionsLabel') },
            ]}
          />
        </MarketingSection>
      ),
    },
    {
      key: 'steps',
      render: (tone) => (
        <MarketingSection key="steps" id="how" tone={tone} heading={t('steps.heading')}>
          <StepList
            steps={[
              { title: t('steps.lessonTitle'), body: t('steps.lessonBody') },
              { title: t('steps.exerciseTitle'), body: t('steps.exerciseBody') },
              { title: t('steps.reviewTitle'), body: t('steps.reviewBody') },
            ]}
          />
        </MarketingSection>
      ),
    },
    {
      key: 'differences',
      render: (tone) => (
        <MarketingSection
          key="differences"
          id="differences"
          tone={tone}
          heading={t('differences.heading')}
        >
          <div className="flex flex-col gap-16 md:gap-24">
            <FeatureRow
              headingLevel="h3"
              claim={t('differences.pronunciationClaim')}
              body={t('differences.pronunciationBody')}
              link={{
                label: t('differences.pronunciationLink'),
                href: MARKETING_ROUTES.pronunciation,
              }}
              shot={
                <ProductShot shot="soundSessionStep" caption={t('differences.pronunciationShot')} />
              }
            />
            <FeatureRow
              headingLevel="h3"
              reverse
              claim={t('differences.feedbackClaim')}
              body={
                <>
                  <p>{t('differences.feedbackBody')}</p>
                  <p className="mt-3 text-sm text-(--ssz-text-muted)">
                    {t('differences.feedbackHonesty')}
                  </p>
                </>
              }
              link={{ label: t('differences.feedbackLink'), href: MARKETING_ROUTES.feedback }}
              shot={<ProductShot shot="precheckAnswer" caption={t('differences.feedbackShot')} />}
            />
            <FeatureRow
              headingLevel="h3"
              claim={t('differences.memoryClaim')}
              body={t('differences.memoryBody')}
              link={{ label: t('differences.memoryLink'), href: MARKETING_ROUTES.memory }}
              shot={<ProductShot shot="reviewQueueRule" caption={t('differences.memoryShot')} />}
            />
          </div>
        </MarketingSection>
      ),
    },
    ...(courses.length > 0
      ? [
          {
            key: 'courses',
            render: (tone: 'plain' | 'tinted') => (
              <MarketingSection
                key="courses"
                id="courses"
                tone={tone}
                heading={t('courses.heading')}
                lead={t('courses.lead')}
              >
                <CourseCardGrid courses={courses} />
                <MoreLink href={MARKETING_ROUTES.catalogue} label={t('courses.all')} />
              </MarketingSection>
            ),
          },
        ]
      : []),
    {
      key: 'audiences',
      render: (tone) => (
        <MarketingSection
          key="audiences"
          id="audiences"
          tone={tone}
          heading={t('audiences.heading')}
        >
          <div className="grid gap-5 md:grid-cols-3">
            <AudienceCard
              icon={GraduationCap}
              title={t('audiences.learnerTitle')}
              body={t('audiences.learnerBody')}
              href={learnerAction.href}
              linkLabel={learnerAction.label}
            />
            <AudienceCard
              icon={UserRound}
              title={t('audiences.tutorTitle')}
              body={t('audiences.tutorBody')}
              href={MARKETING_ROUTES.tutors}
              linkLabel={t('audiences.tutorLink')}
            />
            <AudienceCard
              icon={School}
              title={t('audiences.schoolTitle')}
              body={t('audiences.schoolBody')}
              href={MARKETING_ROUTES.schools}
              linkLabel={t('audiences.schoolLink')}
            />
          </div>
        </MarketingSection>
      ),
    },
    {
      key: 'plans',
      render: (tone) => (
        <MarketingSection
          key="plans"
          id="plans"
          tone={tone}
          heading={t('plans.heading')}
          lead={t('plans.lead')}
        >
          {/* Cards without buttons: «Plus» cannot be bought before payment is built (plan 91, phase 3). */}
          <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
            <PlanCard
              plan="free"
              summary={t('plans.freeSummary')}
              features={[
                t('plans.freeFeatures.firstLessons'),
                t('plans.freeFeatures.review'),
                t('plans.freeFeatures.selfCheck'),
                t('plans.freeFeatures.tryFeedback'),
              ]}
            />
            <PlanCard
              plan="plus"
              highlighted
              summary={t('plans.plusSummary')}
              features={[
                t('plans.plusFeatures.allCourses'),
                t('plans.plusFeatures.feedback'),
                t('plans.plusFeatures.writingReview'),
              ]}
            />
          </div>
          {PRICES_PRELIMINARY ? (
            <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-(--ssz-text-muted)">
              {t('plans.preliminary')}
            </p>
          ) : null}
          <MoreLink href={MARKETING_ROUTES.pricing} label={t('plans.all')} />
        </MarketingSection>
      ),
    },
    {
      key: 'faq',
      render: (tone) => (
        <MarketingSection key="faq" id="faq" tone={tone} heading={t('faq.heading')}>
          <FaqList items={faq} />
          <MoreLink href={MARKETING_ROUTES.faq} label={t('faq.all')} />
        </MarketingSection>
      ),
    },
  ];

  return (
    <>
      <PageHero
        headline={t('hero.headline')}
        subline={t('hero.subline')}
        actions={forViewer([
          startFree,
          { label: t('hero.seeCourses'), href: MARKETING_ROUTES.catalogue },
        ])}
        note={user ? undefined : t('hero.note')}
        shot={<ProductShot shot="soundFeedbackCard" caption={t('hero.shotCaption')} priority />}
      />
      {bands.map((band, index) => band.render(index % 2 === 0 ? 'tinted' : 'plain'))}
      <CtaBand
        headline={t('band.headline')}
        subline={user ? undefined : t('band.subline')}
        actions={forViewer([startFree])}
        note={user ? undefined : t('band.note')}
      />
    </>
  );
}

/** «All courses», «All plans», «All questions» — a quiet link under a band's content. */
function MoreLink({ href, label }: { href: string; label: string }) {
  return (
    <div className="mt-8 text-center">
      <Link
        href={href}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:shadow-focus-primary"
      >
        {label}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}
