'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  useCourseHome,
  COURSE_SCHOOL_CLOSED,
  COURSE_FORBIDDEN,
  COURSE_GONE,
  ErrorState,
  LearningSkeleton,
} from '@/features/learning';
import { CourseUnavailable } from '@/features/school-lifecycle/components/course-unavailable';
import { MaintenanceBadge, SchoolStatusBanner, isObsoleteHistoryOnly } from '@/features/school-lifecycle';

import { CourseHeader } from './course-header';
import { ContinueHero, deriveContinueScenario } from './continue-hero';
import { ViewToggle, type CourseView } from './view-toggle';
import { UnitFlowList } from './unit-flow-list';
import { LevelAccordion } from './level-accordion';
import { SkillIndex } from './skill-index';
import { ReviewCard } from './review-card';
import { CanDoCard } from './can-do-card';

export interface CourseHomePageProps {
  courseId: string;
  locale: string;
}

export function CourseHomePage({ courseId, locale }: CourseHomePageProps) {
  const t = useTranslations('Learning.courseHome');
  const [activeView, setActiveView] = useState<CourseView>('units');
  const tLifecycle = useTranslations('SchoolLifecycle.maintenance');
  const { data, isLoading, isError, error, refetch } = useCourseHome(courseId);

  /* ── Loading skeleton ────────────────────────────────────────────── */
  if (isLoading) {
    return (
      <main className="container mx-auto max-w-5xl px-4 py-8">
        <div
          className="mb-4 h-24 w-full animate-pulse rounded-[18px]"
          style={{ background: 'var(--ssz-bg-surface)' }}
          aria-hidden="true"
        />
        <div className="flex gap-6">
          <div className="min-w-0 flex-1 space-y-4">
            <div
              className="h-46 w-full animate-pulse rounded-2xl"
              style={{ background: 'var(--ssz-bg-subtle)' }}
              aria-hidden="true"
            />
            <LearningSkeleton variant="text" rows={8} />
          </div>
          <div className="hidden w-[280px] shrink-0 space-y-4 lg:block">
            <div
              className="h-48 w-full animate-pulse rounded-2xl"
              style={{ background: 'var(--ssz-bg-surface)' }}
              aria-hidden="true"
            />
            <div
              className="h-64 w-full animate-pulse rounded-2xl"
              style={{ background: 'var(--ssz-bg-surface)' }}
              aria-hidden="true"
            />
          </div>
        </div>
      </main>
    );
  }

  /* ── The school behind the course is closed: its courses are gone, history stays ── */
  if (isError && error?.message === COURSE_SCHOOL_CLOSED) {
    return (
      <main className="container mx-auto max-w-3xl px-4 py-8">
        <SchoolStatusBanner audience="student" status="closed" />
      </main>
    );
  }

  /* ── Not open to this learner / deleted with its school (plan 90, Q11) ── */
  if (isError && (error?.message === COURSE_FORBIDDEN || error?.message === COURSE_GONE)) {
    return <CourseUnavailable kind={error.message === COURSE_GONE ? 'gone' : 'forbidden'} />;
  }

  /* ── Error state ─────────────────────────────────────────────────── */
  if (isError || !data) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-4">
        <ErrorState
          title={t('loadError')}
          description={t('loadErrorSub')}
          onRetry={() => void refetch()}
        />
      </main>
    );
  }

  const {
    courseInfo,
    units,
    levels,
    progress,
    mastery,
    canDo,
    srsDueCount,
    srsReviewedToday,
    srsVocabDue,
    srsExerciseDue,
    overdueAssignmentCount,
  } = data;

  // Read only: an obsolete course kept from a purge, or any course of a closed / purged school.
  const historyOnly =
    courseInfo.schoolStatus === 'closed' ||
    courseInfo.schoolStatus === 'purged' ||
    (courseInfo.maintenanceStatus === 'obsolete' && isObsoleteHistoryOnly(courseInfo));

  const scenario = deriveContinueScenario({
    overdueAssignmentCount,
    srsDueCount,
    modules: progress.modules,
    historyOnly,
  });

  const ctaHref = buildCtaHref({ scenario, courseId, locale, modules: progress.modules });
  const courseHref = `/${locale}/student/courses/${courseId}`;
  const reviewHref = `/${locale}/student/srs`;

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8">
      <SchoolStatusBanner
        audience="student"
        status={courseInfo.schoolStatus}
        closesAt={courseInfo.schoolClosesAt}
        className="mb-4"
      />
      {courseInfo.maintenanceStatus && courseInfo.maintenanceStatus !== 'maintained' && (
        <p
          className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"
          data-testid="maintenance-note"
        >
          <MaintenanceBadge status={courseInfo.maintenanceStatus} />
          {courseInfo.maintenanceStatus !== 'obsolete'
            ? tLifecycle('learnerNote')
            : isObsoleteHistoryOnly(courseInfo)
              ? tLifecycle('learnerObsoleteHistoryNote')
              : tLifecycle('learnerObsoleteNote')}
        </p>
      )}

      {/* Full-width header */}
      <CourseHeader courseInfo={courseInfo} progress={progress} />

      {/* Two-column layout: main (flex-1) + sidebar (280px on lg+) */}
      <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-start">

        {/* ── Left / main column ────────────────────────────────── */}
        <div className="min-w-0 flex-1 space-y-6">
          {/* Continue hero */}
          <ContinueHero scenario={scenario} ctaHref={ctaHref} srsDueCount={srsDueCount} />

          {/* View toggle + unit/skill content */}
          <div>
            <div className="mb-4">
              <ViewToggle value={activeView} onChange={setActiveView} />
            </div>

            {activeView === 'units' ? (
              <div
                className="rounded-2xl border"
                style={{
                  borderColor: 'var(--ssz-border-default)',
                  background: 'var(--ssz-bg-surface)',
                  boxShadow: 'var(--ssz-shadow-xs)',
                }}
              >
                <div className="px-5">
                  {levels.length > 0 ? (
                    <LevelAccordion levels={levels} courseId={courseId} locale={locale} />
                  ) : (
                    <UnitFlowList units={units} courseId={courseId} locale={locale} />
                  )}
                </div>
              </div>
            ) : (
              <SkillIndex skills={mastery.bySkill} courseHref={courseHref} />
            )}
          </div>

          {/* Sidebar cards on mobile/tablet (below main content) */}
          <div className="space-y-4 lg:hidden">
            <ReviewCard
              dueCount={srsDueCount}
              reviewedToday={srsReviewedToday}
              vocabDue={srsVocabDue}
              exerciseDue={srsExerciseDue}
              reviewHref={reviewHref}
            />
            <CanDoCard items={canDo.items} units={units} />
          </div>
        </div>

        {/* ── Right / sidebar column (lg+) ──────────────────────── */}
        <aside className="hidden w-[280px] shrink-0 space-y-4 lg:block" aria-label="Course sidebar">
          <ReviewCard
            dueCount={srsDueCount}
            reviewedToday={srsReviewedToday}
            vocabDue={srsVocabDue}
            exerciseDue={srsExerciseDue}
            reviewHref={reviewHref}
          />
          <CanDoCard items={canDo.items} units={units} />
        </aside>
      </div>
    </main>
  );
}

/* ── Build CTA href from scenario ────────────────────────────────── */

function buildCtaHref(opts: {
  scenario: string;
  courseId: string;
  locale: string;
  modules: { moduleId: string; status: string }[];
}): string {
  const { scenario, courseId, locale, modules } = opts;
  const base = `/${locale}/student`;

  if (scenario === 'overdue') return `${base}/assignments`;
  if (scenario === 'review') return `${base}/srs`;

  if (scenario === 'history') {
    const open = modules.find((m) => m.status === 'in_progress') ?? modules[0];
    return open ? `${base}/courses/${courseId}/${open.moduleId}` : `${base}/courses/${courseId}`;
  }
  if (scenario === 'resume') {
    const active = modules.find((m) => m.status === 'in_progress');
    if (active) return `${base}/courses/${courseId}/${active.moduleId}`;
  }
  if (scenario === 'start' || scenario === 'begin') {
    const next = modules.find((m) => m.status === 'not_started');
    if (next) return `${base}/courses/${courseId}/${next.moduleId}`;
  }
  const lastLocked = [...modules].reverse().find((m) => m.status === 'not_started');
  if (lastLocked) return `${base}/courses/${courseId}/${lastLocked.moduleId}`;
  return `${base}/courses`;
}
