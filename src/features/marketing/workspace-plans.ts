import 'server-only';

import { getTranslations } from 'next-intl/server';

import type { MarketingAction } from './actions';
import { PLANS_BY_AUDIENCE, type MarketingPlanId } from './pricing';
import { CONTACT_PATH, SIGN_UP_PATHS } from './routes';

/** One plan card as a page lays it out; `PlanCardRow` draws a list of them. */
export type PlanCardSpec = {
  plan: MarketingPlanId;
  summary: string;
  features: readonly string[];
  /** Not yet resolved for the viewer — `forViewer` of the caller does that. */
  action?: MarketingAction;
  highlighted?: boolean;
};

export type WorkspaceAudience = 'tutor' | 'school';

/**
 * The tutor's and the school's plan cards (spec 20 §4.6, §5.1 block 7, §5.2 block 9), written once
 * for `/pricing` and for `/for-tutors` / `/for-schools`, so a card says the same on every page.
 * Words come from `MarketingPricing.workspace`, numbers from `pricing.ts` (drawn by `PlanCard`).
 *
 * Told as built: «Start» opens at sign-up — the tutor's form, as creating a school is off the open
 * path (plan 97, Р7; OQ-152 (а)); «Tutor», «School» and «Large school» are switched on by us on
 * request during early access, so their button is «Write to us» (OQ-156).
 */
export async function readWorkspacePlans(audience: WorkspaceAudience): Promise<PlanCardSpec[]> {
  const t = await getTranslations('MarketingPricing');

  const writeToUs: MarketingAction = { label: t('actions.writeToUs'), href: CONTACT_PATH };
  const startFeatures = [
    t('workspace.startFeatures.teaching'),
    t('workspace.startFeatures.ownCourses'),
    t('workspace.startFeatures.tryAi'),
  ];
  const paidFeatures = [
    t('workspace.paidFeatures.everythingInStart'),
    t('workspace.paidFeatures.ai'),
    t('workspace.paidFeatures.learnerAi'),
  ];

  const cards: Record<WorkspaceAudience, PlanCardSpec[]> = {
    tutor: [
      {
        plan: 'start',
        summary: t('workspace.startSummaryTutor'),
        features: startFeatures,
        action: { label: t('actions.createWorkspace'), href: SIGN_UP_PATHS.tutor, signUp: true },
      },
      {
        plan: 'tutor',
        summary: t('workspace.tutorSummary'),
        features: paidFeatures,
        action: writeToUs,
        highlighted: true,
      },
    ],
    school: [
      {
        plan: 'start',
        summary: t('workspace.startSummarySchool'),
        features: startFeatures,
        action: { label: t('actions.startAsTutor'), href: SIGN_UP_PATHS.tutor, signUp: true },
      },
      {
        plan: 'school',
        summary: t('workspace.schoolSummary'),
        features: paidFeatures,
        action: writeToUs,
        highlighted: true,
      },
      {
        plan: 'largeSchool',
        summary: t('workspace.largeSchoolSummary'),
        features: [t('workspace.largeSchoolFeatures.everythingInSchool')],
        action: writeToUs,
      },
    ],
  };

  // The cards follow the order of the pricing tabs, which is the one place that order is kept.
  const order = PLANS_BY_AUDIENCE[audience];
  return [...cards[audience]].sort((a, b) => order.indexOf(a.plan) - order.indexOf(b.plan));
}
