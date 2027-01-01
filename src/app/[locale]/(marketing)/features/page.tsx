import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
  AudioLines,
  BookOpen,
  CalendarDays,
  Check,
  ChartLine,
  ClipboardList,
  Inbox,
  ListChecks,
  MessageSquareText,
  PencilRuler,
  Repeat,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer, type MarketingAction } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { FeatureTile, FeatureTileGrid } from '@/features/marketing/components/feature-tile';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { MoreLink } from '@/features/marketing/components/more-link';
import { PageHero } from '@/features/marketing/components/page-hero';
import { MARKETING_FACTS } from '@/features/marketing/facts';
import { MARKETING_FLAGS } from '@/features/marketing/flags';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES, SIGN_UP_PATHS } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingFeatures' });
  return pageMetadata(locale, MARKETING_ROUTES.features, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * Everything the platform does, on one page, for someone comparing (spec 20 §4.2): six tiles for
 * the learner — three of them lead to their own pages — six for the teacher, four short facts and
 * the closing band. The phone tile says «coming» until the app is in the store.
 */
export default async function FeaturesPage() {
  const [t, tNav, tBlocks, user] = await Promise.all([
    getTranslations('MarketingFeatures'),
    getTranslations('Marketing.nav'),
    getTranslations('Marketing.blocks'),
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
        <FeatureTileGrid>
          <FeatureTile
            icon={BookOpen}
            title={t('learner.lessonsTitle')}
            body={t('learner.lessonsBody')}
          />
          <FeatureTile
            icon={ListChecks}
            title={t('learner.exercisesTitle', { count: MARKETING_FACTS.exerciseTypes })}
            body={t('learner.exercisesBody')}
          />
          <FeatureTile
            icon={AudioLines}
            title={t('learner.pronunciationTitle')}
            body={t('learner.pronunciationBody')}
            link={{ label: t('learner.pronunciationLink'), href: MARKETING_ROUTES.pronunciation }}
          />
          <FeatureTile
            icon={MessageSquareText}
            title={t('learner.feedbackTitle')}
            body={t('learner.feedbackBody')}
            link={{ label: t('learner.feedbackLink'), href: MARKETING_ROUTES.feedback }}
          />
          <FeatureTile
            icon={Repeat}
            title={t('learner.memoryTitle')}
            body={t('learner.memoryBody')}
            link={{ label: t('learner.memoryLink'), href: MARKETING_ROUTES.memory }}
          />
          <FeatureTile
            icon={Smartphone}
            title={t('learner.phoneTitle')}
            body={t('learner.phoneBody')}
            soon={MARKETING_FLAGS.appPublished ? undefined : tBlocks('soon')}
          />
        </FeatureTileGrid>
      </MarketingSection>

      <MarketingSection id="teacher" heading={t('teacher.heading')}>
        <FeatureTileGrid>
          <FeatureTile
            icon={PencilRuler}
            title={t('teacher.builderTitle')}
            body={t('teacher.builderBody')}
          />
          <FeatureTile
            icon={CalendarDays}
            title={t('teacher.groupsTitle')}
            body={t('teacher.groupsBody')}
          />
          <FeatureTile
            icon={ClipboardList}
            title={t('teacher.assignmentsTitle')}
            body={t('teacher.assignmentsBody')}
          />
          <FeatureTile
            icon={Inbox}
            title={t('teacher.reviewTitle')}
            body={t('teacher.reviewBody')}
          />
          <FeatureTile
            icon={ChartLine}
            title={t('teacher.progressTitle')}
            body={t('teacher.progressBody')}
          />
          <FeatureTile
            icon={SlidersHorizontal}
            title={t('teacher.aiTitle')}
            body={t('teacher.aiBody')}
          />
        </FeatureTileGrid>
        <MoreLink href={MARKETING_ROUTES.tutors} label={t('teacher.link')} />
      </MarketingSection>

      <MarketingSection id="basics" tone="tinted" heading={t('basics.heading')} width="text">
        <ul className="grid gap-4 sm:grid-cols-2">
          {[t('basics.languages'), t('basics.cefr'), t('basics.twoFactor'), t('basics.data')].map(
            (item) => (
              <li key={item} className="flex items-start gap-3 text-(--ssz-text-primary)">
                <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>{item}</span>
              </li>
            ),
          )}
        </ul>
      </MarketingSection>

      <CtaBand
        headline={t('band.headline')}
        subline={user ? undefined : t('band.subline')}
        actions={actions}
      />
    </>
  );
}
