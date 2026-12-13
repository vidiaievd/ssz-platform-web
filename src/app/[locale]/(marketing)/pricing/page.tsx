import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/api/get-current-user';
import { actionsForViewer, type MarketingAction } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FaqList } from '@/features/marketing/components/faq-list';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { MoreLink } from '@/features/marketing/components/more-link';
import { PageHero } from '@/features/marketing/components/page-hero';
import { PlanCard } from '@/features/marketing/components/plan-card';
import { PlanTable, type PlanTableValue } from '@/features/marketing/components/plan-table';
import { PricingTabs, type PricingPanel } from '@/features/marketing/components/pricing-tabs';
import { PRICING_FAQ, readFaq } from '@/features/marketing/faq';
import { MARKETING_FLAGS } from '@/features/marketing/flags';
import { pageMetadata } from '@/features/marketing/page-metadata';
import {
  isPlanShown,
  parsePricingAudience,
  PLANS,
  PLANS_BY_AUDIENCE,
  PRICES_PRELIMINARY,
  type BillingPeriod,
  type MarketingPlanId,
} from '@/features/marketing/pricing';
import { CONTACT_PATH, MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = {
  params: Promise<{ locale: Locale }>;
  searchParams?: Promise<{ for?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingPricing' });
  return pageMetadata(locale, MARKETING_ROUTES.pricing, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

type CardSpec = {
  plan: MarketingPlanId;
  summary: string;
  features: readonly string[];
  action?: MarketingAction;
  highlighted?: boolean;
};

/**
 * Plans (spec 20 §4.6): three tabs — learner (default), tutor, school — kept in the address as
 * `?for=`; the month / year switch on the learner's tab only, while schools do not pay. Every
 * number comes from `pricing.ts`; the words never say «credits» or name a feature key.
 *
 * Told as built: «Plus» cannot be bought yet (payment is plan 91, phase 3), so its card has no
 * button and the page says payment opens later; workspace plans are free in early access and their
 * prices are a guide; «Tutor» and «School» are switched on by us on request, so their button is
 * «Write to us». The «Exam» plan and its column stay out while `examTrack` is off.
 */
export default async function PricingPage({ searchParams }: Partial<Props> = {}) {
  const [t, tPlans, tNav, user, faq, query] = await Promise.all([
    getTranslations('MarketingPricing'),
    getTranslations('Marketing.plans'),
    getTranslations('Marketing.nav'),
    getCurrentUser(),
    readFaq(PRICING_FAQ),
    searchParams ?? Promise.resolve({} as { for?: string | string[] }),
  ]);
  const initial = parsePricingAudience(query.for);
  const viewer = user ? { roles: user.roles } : null;
  // One action in, one out: a sign-up becomes «To my dashboard», anything else stays.
  const forViewer = (action: MarketingAction): MarketingAction =>
    actionsForViewer([action], viewer, tNav('toDashboard'))[0] ?? action;

  const startFree: MarketingAction = {
    label: t('actions.startFree'),
    href: SIGN_UP_PATHS.student,
    signUp: true,
  };
  const createWorkspace: MarketingAction = {
    label: t('actions.createWorkspace'),
    href: SIGN_UP_PATHS.tutor,
    signUp: true,
  };
  const startAsTutor: MarketingAction = {
    label: t('actions.startAsTutor'),
    href: SIGN_UP_PATHS.tutor,
    signUp: true,
  };
  const writeToUs: MarketingAction = { label: t('actions.writeToUs'), href: CONTACT_PATH };

  // Facts the table states are read off `pricing.ts`, like the cards' (spec 20 §3.4).
  const seats = (id: MarketingPlanId): string => {
    const value = PLANS[id].studentSeats;
    if (typeof value === 'number') return tPlans('seats', { count: value });
    return value ? tPlans('seatsFrom', { count: value.from }) : '';
  };
  const soundHours = (id: MarketingPlanId): PlanTableValue => {
    const hours = PLANS[id].soundHoursPerMonth;
    return hours ? t('values.soundHours', { hours }) : false;
  };

  const cardRow = (audience: 'student' | 'tutor' | 'school', specs: readonly CardSpec[]) => {
    const shown = specs.filter((spec) => isPlanShown(PLANS[spec.plan], MARKETING_FLAGS));
    const render = (billing: BillingPeriod) => (
      <div
        className={
          shown.length >= 3
            ? 'grid gap-5 md:grid-cols-2 lg:grid-cols-3'
            : 'mx-auto grid max-w-3xl gap-5 md:grid-cols-2'
        }
      >
        {shown.map((spec) => (
          <PlanCard
            key={spec.plan}
            plan={spec.plan}
            summary={spec.summary}
            features={spec.features}
            action={spec.action ? forViewer(spec.action) : undefined}
            highlighted={spec.highlighted}
            billing={billing}
            idScope={billing === 'year' ? `${audience}-year` : audience}
          />
        ))}
      </div>
    );
    return { month: render('month'), year: render('year') };
  };

  const notes = (items: readonly { title: string; body: string }[]) => (
    <div className="mt-12">
      <h2 className="mb-6 text-center text-xl font-bold text-(--ssz-text-primary) md:text-2xl">
        {t('notes.heading')}
      </h2>
      <FeatureTileGrid columns={items.length === 4 ? 4 : items.length === 2 ? 2 : 3}>
        {items.map((item) => (
          <FeatureTile key={item.title} title={item.title} body={item.body} />
        ))}
      </FeatureTileGrid>
    </div>
  );

  // ── Learner ─────────────────────────────────────────────────────────────
  const studentCards = cardRow('student', [
    {
      plan: 'free',
      summary: t('student.freeSummary'),
      features: [
        t('student.freeFeatures.firstLessons'),
        t('student.freeFeatures.review'),
        t('student.freeFeatures.selfCheck'),
        t('student.freeFeatures.tryFeedback'),
      ],
      action: startFree,
    },
    {
      plan: 'plus',
      summary: t('student.plusSummary'),
      features: [
        t('student.plusFeatures.allCourses'),
        t('student.plusFeatures.feedback'),
        t('student.plusFeatures.sessions'),
        t('student.plusFeatures.writingReview'),
      ],
      highlighted: true,
    },
    {
      plan: 'exam',
      summary: t('student.examSummary'),
      features: [t('student.examFeatures.plus'), t('student.examFeatures.mockExam')],
    },
  ]);
  const student: PricingPanel = {
    cards: studentCards.month,
    yearlyCards: studentCards.year,
    details: (
      <>
        <p className="mx-auto mb-10 max-w-3xl text-center text-sm text-(--ssz-text-secondary)">
          {t('student.paymentLater')}
        </p>
        <PlanTable
          caption={t('student.tableCaption')}
          plans={PLANS_BY_AUDIENCE.student}
          rows={[
            {
              feature: t('rows.courses'),
              values: {
                free: t('values.firstLessons'),
                plus: t('values.allCourses'),
                exam: t('values.allCoursesExam'),
              },
            },
            { feature: t('rows.review'), values: { free: true, plus: true, exam: true } },
            { feature: t('rows.selfCheck'), values: { free: true, plus: true, exam: true } },
            {
              feature: t('rows.feedback'),
              values: {
                free: t('values.tryIt'),
                plus: t('values.fairUse'),
                exam: t('values.fairUse'),
              },
            },
            {
              feature: t('rows.sessions'),
              values: {
                free: t('values.sessionsFree'),
                plus: t('values.sessionsDaily'),
                exam: t('values.sessionsDaily'),
              },
            },
            {
              feature: t('rows.readingSounds'),
              values: { free: false, plus: soundHours('plus'), exam: soundHours('exam') },
            },
            { feature: t('rows.writingReview'), values: { free: false, plus: true, exam: true } },
            ...(MARKETING_FLAGS.examTrack
              ? [{ feature: t('rows.mockExam'), values: { free: false, plus: false, exam: true } }]
              : []),
          ]}
        />
        {notes([
          { title: t('notes.fairUseTitle'), body: t('notes.fairUseBody') },
          { title: t('notes.soundOutTitle'), body: t('notes.soundOutBody') },
          { title: t('notes.cancelTitle'), body: t('notes.cancelBody') },
          { title: t('notes.vatTitle'), body: t('notes.vatBody') },
        ])}
      </>
    ),
  };

  // ── Tutor and school: shared rows, early access ────────────────────────
  const workspaceRows = (plans: readonly MarketingPlanId[]) => {
    const all = (value: PlanTableValue) =>
      Object.fromEntries(plans.map((id) => [id, value])) as Partial<
        Record<MarketingPlanId, PlanTableValue>
      >;
    const paid = (value: PlanTableValue) => ({ ...all(value), start: t('values.tryIt') });
    return [
      {
        feature: t('rows.seats'),
        values: Object.fromEntries(plans.map((id) => [id, seats(id)])) as Partial<
          Record<MarketingPlanId, PlanTableValue>
        >,
      },
      { feature: t('rows.teaching'), values: all(true) },
      { feature: t('rows.ownCourses'), values: all(true) },
      { feature: t('rows.reviewDraft'), values: paid(true) },
      { feature: t('rows.authoring'), values: paid(true) },
      {
        feature: t('rows.learnerAi'),
        values: { ...all(t('values.withCeiling')), start: false },
      },
    ];
  };
  const workspaceNotes = [
    { title: t('notes.earlyAccessTitle'), body: t('notes.earlyAccessBody') },
    { title: t('notes.moreSeatsTitle'), body: t('notes.moreSeatsBody') },
    { title: t('notes.vatWorkspaceTitle'), body: t('notes.vatWorkspaceBody') },
  ];
  const startFeatures = [
    t('workspace.startFeatures.teaching'),
    t('workspace.startFeatures.ownCourses'),
    t('workspace.startFeatures.tryAi'),
  ];

  const tutorCards = cardRow('tutor', [
    {
      plan: 'start',
      summary: t('workspace.startSummaryTutor'),
      features: startFeatures,
      action: createWorkspace,
    },
    {
      plan: 'tutor',
      summary: t('workspace.tutorSummary'),
      features: [
        t('workspace.paidFeatures.everythingInStart'),
        t('workspace.paidFeatures.ai'),
        t('workspace.paidFeatures.learnerAi'),
      ],
      action: writeToUs,
      highlighted: true,
    },
  ]);
  const tutor: PricingPanel = {
    cards: tutorCards.month,
    details: (
      <>
        <PlanTable
          caption={t('workspace.tutorTableCaption')}
          plans={PLANS_BY_AUDIENCE.tutor}
          rows={workspaceRows(PLANS_BY_AUDIENCE.tutor)}
        />
        {notes(workspaceNotes)}
      </>
    ),
  };

  const schoolCards = cardRow('school', [
    {
      plan: 'start',
      summary: t('workspace.startSummarySchool'),
      features: startFeatures,
      action: startAsTutor,
    },
    {
      plan: 'school',
      summary: t('workspace.schoolSummary'),
      features: [
        t('workspace.paidFeatures.everythingInStart'),
        t('workspace.paidFeatures.ai'),
        t('workspace.paidFeatures.learnerAi'),
      ],
      action: writeToUs,
      highlighted: true,
    },
    {
      plan: 'largeSchool',
      summary: t('workspace.largeSchoolSummary'),
      features: [t('workspace.largeSchoolFeatures.everythingInSchool')],
      action: writeToUs,
    },
  ]);
  const school: PricingPanel = {
    cards: schoolCards.month,
    details: (
      <>
        <PlanTable
          caption={t('workspace.schoolTableCaption')}
          plans={PLANS_BY_AUDIENCE.school}
          rows={workspaceRows(PLANS_BY_AUDIENCE.school)}
        />
        {notes(workspaceNotes)}
      </>
    ),
  };

  return (
    <>
      <PageHero headline={t('hero.headline')} subline={t('hero.subline')} actions={[]} />

      <MarketingSection id="plans" className="pt-0 md:pt-0">
        <PricingTabs
          // A client-side move to another `?for=` remounts the tabs on the tab it names.
          key={initial}
          initial={initial}
          labels={{
            tablist: t('tabs.label'),
            tabs: { student: t('tabs.student'), tutor: t('tabs.tutor'), school: t('tabs.school') },
            billing: t('billing.label'),
            month: t('billing.month'),
            year: t('billing.year'),
          }}
          panels={{ student, tutor, school }}
        />
        {PRICES_PRELIMINARY ? (
          <p className="mx-auto mt-10 max-w-3xl text-center text-sm text-(--ssz-text-muted)">
            {t('preliminary')}
          </p>
        ) : null}
      </MarketingSection>

      <MarketingSection id="faq" tone="tinted" heading={t('faq.heading')}>
        <FaqList items={faq} />
        <MoreLink href={MARKETING_ROUTES.faq} label={t('faq.all')} />
      </MarketingSection>

      <CtaBand
        headline={t('band.headline')}
        subline={user ? undefined : t('band.subline')}
        actions={[forViewer(startFree)]}
      />
    </>
  );
}
