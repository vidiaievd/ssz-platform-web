'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import {
  ErrorState,
  LearningSkeleton,
  useCourseHome,
  useFlushProgressOutbox,
  useUnitContents,
  useUpsertProgress,
  useRefreshProgress,
} from '@/features/learning';
import { LANG_EMOJI } from '@/features/student/course-home';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks';
import { SchoolStatusBanner, SchoolWritableProvider } from '@/features/school-lifecycle';
import { useCurrentUser } from '@/features/auth/api/use-current-user';
import { useMyProfile } from '@/features/profile/api/use-my-profile';
import { teachesTheory } from '@/features/pronunciation-theory';

import { cn } from '@/lib/utils';

import { ContentsSidebar } from './contents-sidebar';
import { ReaderRailProvider, useReaderRailHost } from './reader-rail';
import { TEXT_WIDTH_PX, useReadingModeStore } from '../stores/reading-mode-store';
import { ReaderTopBar } from './reader-top-bar';
import { LessonFooterNav } from './lesson-footer-nav';
import { VocabularyPage } from './vocabulary-page';
import { GuidePage } from './guide-page';
import { DialoguePage } from './dialogue-page';
import { TextLessonPage } from './text-lesson-page';
import { VideoLessonPage } from './video-lesson-page';
import { ListeningLessonPage } from './listening-lesson-page';
import { GrammarLessonPage } from './grammar-lesson-page';
import { LiveLessonPage } from './live-lesson-page';
import { ExercisePage } from './exercise-page';
import { UnitEntryRedirect } from './unit-entry-redirect';
import { PracticePage } from './practice-page';
import { RelatedMaterial } from './related-material';
import {
  buildItemHref,
  findNextUnit,
  findSourceLessonItemId,
  flattenSections,
  isStaleItemId,
  mapCourseLevelsToSidebarLevels,
  mapCourseUnitsToSidebarUnits,
  mapContentItemKind,
  mapUnitContentsToSections,
  practiceSectionIdOf,
} from '../lib/map-reader-data';

/**
 * Below Tailwind's `lg` the open contents beside the app's own sidebar leave the text no
 * room (on a phone, under 100px), so there it is a narrow strip that opens over the page.
 */
export const NARROW_READER_QUERY = '(max-width: 1023px)';

export interface ReaderShellProps {
  courseId: string;
  unitId: string;
  itemId: string;
  children: ReactNode;
  footer?: boolean;
  maxWidth?: number;
  /** Fired when the learner activates the footer "Next" link. */
  onNextItem?: () => void;
}

export function ReaderShell({
  courseId,
  unitId,
  itemId,
  children,
  footer = true,
  maxWidth,
  onNextItem,
}: ReaderShellProps) {
  const t = useTranslations('Learning.reader.sidebar');
  const locale = useLocale();
  const narrow = useMediaQuery(NARROW_READER_QUERY);
  const [collapsed, setCollapsed] = useState(false);
  // The item the drawer was opened on, not a flag: going anywhere else closes it.
  const [drawerItemId, setDrawerItemId] = useState<string | null>(null);
  // Destructured, not held as one object: passing `rail.setContainer` to a
  // `ref` makes the compiler treat the whole object as a ref, and reading
  // `rail.occupied` during render then trips its refs rule.
  const { value: railValue, setContainer: setRailContainer, occupied: railOccupied } =
    useReaderRailHost();
  const textWidth = useReadingModeStore((s) => s.textWidth);

  const { data: profile } = useMyProfile();
  const { data: currentUser } = useCurrentUser();
  // The same name the app's user menu shows, so both circles carry one initial.
  const avatarName =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || currentUser?.email;

  const courseHome = useCourseHome(courseId);
  const unitContents = useUnitContents(unitId);
  const upsertProgress = useUpsertProgress(courseId, unitId);
  const refreshProgress = useRefreshProgress(courseId, unitId);
  const flushProgressOutbox = useFlushProgressOutbox(courseId, unitId);

  const startedAtRef = useRef<number>(undefined);
  useEffect(() => {
    startedAtRef.current = Date.now();
  }, [itemId]);

  // 47.0: a progress ping that fails is queued (`use-upsert-progress.ts`), not
  // surfaced — the learner has no decision to make over a checkbox they didn't
  // write. This is where the queue gets its other chances to leave silently.
  useEffect(() => {
    void flushProgressOutbox();
    const onFocusRegained = () => void flushProgressOutbox();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void flushProgressOutbox();
    };
    window.addEventListener('online', onFocusRegained);
    window.addEventListener('focus', onFocusRegained);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onFocusRegained);
      window.removeEventListener('focus', onFocusRegained);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [flushProgressOutbox]);

  const isLoading = courseHome.isLoading || unitContents.isLoading;
  const isError = courseHome.isError || unitContents.isError;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-(--ssz-bg-base)">
        <LearningSkeleton variant="list" rows={5} className="w-80" />
      </div>
    );
  }

  if (isError || !courseHome.data || !unitContents.data) {
    return (
      <div className="flex h-full items-center justify-center bg-(--ssz-bg-base)">
        <ErrorState
          onRetry={() => {
            courseHome.refetch();
            unitContents.refetch();
          }}
        />
      </div>
    );
  }

  const { courseInfo, units, levels, progress } = courseHome.data;
  const contents = unitContents.data;

  // An address from before the module was last published names nothing now (ids are
  // per-version): go to the unit's entry rather than to a page that says it is coming.
  if (isStaleItemId(contents, itemId)) {
    return <UnitEntryRedirect courseId={courseId} unitId={unitId} />;
  }

  const formatMinutes = (minutes: number) => t('durationMinutes', { n: minutes });
  const activeUnitSections = mapUnitContentsToSections(contents, courseId, formatMinutes, {
    other: t('otherItems'),
    practiceTitle: t('practiceTitle'),
    practiceCount: (n: number) => t('practiceCount', { n }),
  });
  const sidebarUnits = mapCourseUnitsToSidebarUnits(units, courseId, unitId, activeUnitSections);
  const sidebarLevels = mapCourseLevelsToSidebarLevels(
    levels ?? [],
    courseId,
    unitId,
    activeUnitSections,
  );
  const flatItems = flattenSections(activeUnitSections);
  const nextUnit = findNextUnit(sidebarLevels, sidebarUnits, unitId);
  const activeItem = flatItems.find((i) => i.id === itemId);

  const allContentItems = [...contents.sections.flatMap((s) => s.items), ...contents.ungroupedItems];
  const activeContentItem = allContentItems.find((i) => i.id === itemId);
  /* A collapsed exercise section is addressed by `practice-<sectionId>`, so it
     has no content item of its own — the whole section is the page. */
  const practiceSectionId = practiceSectionIdOf(itemId);
  const practiceSection = practiceSectionId
    ? contents.sections.find((s) => s.id === practiceSectionId)
    : undefined;
  const activeKind = practiceSection
    ? 'exercise'
    : activeContentItem
      ? mapContentItemKind(activeContentItem.contentType, activeContentItem.lessonKind)
      : 'text';
  const activeTitle = practiceSection?.title ?? activeContentItem?.title ?? activeItem?.title ?? '';

  /**
   * The unit's own text, for the runners that offer a way back to it — today only
   * `multiple_choice_group`'s «Til teksten» (plan 54 Q5). The exercise itself carries no
   * lesson id; the reader is the layer that knows where an exercise stands.
   *
   * Prefixed here because the runner draws a plain anchor rather than the locale-aware
   * `Link` — see the note on `sourceHref` in the table body.
   */
  const sourceLessonItemId = findSourceLessonItemId(contents);
  const sourceHref =
    sourceLessonItemId === null
      ? undefined
      : `/${locale}${buildItemHref(courseId, contents.moduleId, sourceLessonItemId)}`;

  const activeUnit = units.find((u) => u.id === unitId);
  const moduleVocabularyListId = allContentItems.find((i) => i.contentType === 'VOCABULARY_LIST')?.contentId;

  function handleNext() {
    // An exercise is done when the engine says it passed (plan 76, 2.6) — moving past it
    // is not finishing it. Everything else here is done by being read.
    if (
      activeContentItem &&
      activeContentItem.contentType !== 'EXERCISE' &&
      activeContentItem.status !== 'completed'
    ) {
      const timeSpentSeconds = Math.max(
        0,
        Math.round((Date.now() - (startedAtRef.current ?? Date.now())) / 1000),
      );
      upsertProgress.mutate({
        contentType: activeContentItem.contentType,
        contentId: activeContentItem.contentId,
        timeSpentSeconds,
        completed: true,
      });
    }
    onNextItem?.();
  }

  /**
   * A task was checked: look again once the engine's verdict has reached progress. The
   * reader used to record the task as done here, whatever the verdict — a failed one, or
   * one handed to a teacher — and that is where «Done» before approval came from.
   */
  function handleExerciseChecked() {
    refreshProgress();
  }

  let content: ReactNode = children;
  if (practiceSection) {
    content = (
      <PracticePage
        key={practiceSection.id}
        title={practiceSection.title}
        items={practiceSection.items}
        onExerciseChecked={handleExerciseChecked}
        {...(sourceHref === undefined ? {} : { sourceHref })}
      />
    );
  } else if (activeKind === 'vocab' && activeContentItem) {
    content = (
      <VocabularyPage
        vocabularyListId={activeContentItem.contentId}
        cefrLevel={courseInfo.cefrLevel}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        srsVocabDue={courseHome.data.srsVocabDue}
        siblingItems={flatItems}
        currentItemId={itemId}
      />
    );
  } else if (activeKind === 'text' && activeContentItem) {
    content = (
      <TextLessonPage
        lessonId={activeContentItem.contentId}
        vocabularyListId={moduleVocabularyListId}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        cefrLevel={courseInfo.cefrLevel}
        status={activeContentItem.status}
        courseId={courseId}
        unitId={unitId}
      />
    );
  } else if (activeKind === 'guide' && activeContentItem) {
    content = (
      <GuidePage
        lessonId={activeContentItem.contentId}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        cefrLevel={courseInfo.cefrLevel}
      />
    );
  } else if (activeKind === 'dialogue' && activeContentItem) {
    content = (
      <DialoguePage
        // Not the bare id: `RelatedMaterial` beside it is keyed by that.
        key={`dialogue:${activeContentItem.contentId}`}
        lessonId={activeContentItem.contentId}
        vocabularyListId={moduleVocabularyListId}
        targetLanguage={courseInfo.targetLanguage}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        cefrLevel={courseInfo.cefrLevel}
      />
    );
  } else if (activeKind === 'video' && activeContentItem) {
    content = (
      <VideoLessonPage
        lessonId={activeContentItem.contentId}
        vocabularyListId={moduleVocabularyListId}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        cefrLevel={courseInfo.cefrLevel}
      />
    );
  } else if (activeKind === 'audio' && activeContentItem) {
    content = (
      <ListeningLessonPage
        lessonId={activeContentItem.contentId}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        cefrLevel={courseInfo.cefrLevel}
      />
    );
  } else if (activeKind === 'grammar' && activeContentItem) {
    content = (
      <GrammarLessonPage
        ruleId={activeContentItem.contentId}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
        cefrLevel={courseInfo.cefrLevel}
      />
    );
  } else if (activeKind === 'live' && activeContentItem) {
    content = (
      <LiveLessonPage
        lessonId={activeContentItem.contentId}
        unitPosition={activeUnit?.position ?? 0}
        courseTitle={courseInfo.title}
      />
    );
  } else if (activeKind === 'exercise' && activeContentItem) {
    // key: remount per item so the solver's per-exercise state resets.
    content = (
      <ExercisePage
        key={activeContentItem.contentId}
        exerciseId={activeContentItem.contentId}
        onChecked={handleExerciseChecked}
        {...(sourceHref === undefined ? {} : { sourceHref })}
        {...(activeContentItem.title === null ? {} : { title: activeContentItem.title })}
      />
    );
  }
  // A recording and a video are texts an exercise may be written to, as a reading is.
  const relatedKind =
    practiceSection || !activeContentItem
      ? null
      : activeKind === 'grammar'
        ? 'rule'
        : activeKind === 'text' ||
            activeKind === 'dialogue' ||
            activeKind === 'audio' ||
            activeKind === 'video'
          ? 'text'
          : null;
  // Only prose is reader-adjustable: the other kinds are laid out around media
  // and cards, where width is a design decision rather than a reading-comfort one.
  //
  // Practice is the widest of them, and the reason is `sentence_schema`: its board is a
  // chart of seven named fields side by side, and a chart that has to be scrolled to be
  // read is not a chart. Seven columns need 764px at the handoff's own floor, and by the
  // time the page padding and the task card have taken their share, 820px left 716 — so
  // the board fell back to the phone layout on a desktop. The handoff draws it at ~950px;
  // this is that width, plus what the two paddings take.
  //
  // A single exercise opened by its own link gets the practice width for the same reason:
  // the 680 below is a cap written for prose, and an exercise reaching it through the
  // "everything else" branch got 616px of body — under `multiple_choice_group`'s own 640px
  // table threshold. The same exercise then looked like a table on the practice page and
  // like cards through a direct link. Wide bodies decide their own layout; narrow ones
  // (short_answer, gap-fill) centre themselves inside whatever they are given.
  const effectiveMaxWidth =
    maxWidth ??
    (practiceSection || activeKind === 'exercise'
      ? 1040
      : activeKind === 'vocab'
        ? 780
        : activeKind === 'video'
          ? 880
          : activeKind === 'text'
            ? TEXT_WIDTH_PX[textWidth]
            : 680);

  const sidebarProps = {
    course: {
      title: courseInfo.title,
      flag: LANG_EMOJI[courseInfo.targetLanguage],
      subtitle: [courseInfo.schoolName, courseInfo.groupName].filter(Boolean).join(' · ') || undefined,
      percentComplete: progress.percentComplete,
      itemsDone: progress.completedLessons,
      itemsTotal: progress.totalLessons,
    },
    units: sidebarUnits,
    levels: sidebarLevels,
    activeItemId: itemId,
    activeUnitId: unitId,
  };

  return (
    /*
      h-full, not h-screen: this renders inside AppShell's <main>, which is
      already a scroll area sized to the viewport minus the topbar. A second
      full viewport height in there made the shell overflow its container by
      exactly the topbar's height — the outer scrollbar that pushed the footer
      nav below the fold no matter how the footer itself was positioned.
    */
    <div className="flex h-full overflow-hidden">
      {narrow ? (
        <>
          <ContentsSidebar
            {...sidebarProps}
            collapsed
            onToggleCollapse={() => setDrawerItemId(itemId)}
          />
          <Sheet
            open={drawerItemId === itemId}
            onOpenChange={(open) => setDrawerItemId(open ? itemId : null)}
          >
            <SheetContent
              side="left"
              showCloseButton={false}
              aria-describedby={undefined}
              className="gap-0 data-[side=left]:w-74 data-[side=left]:max-w-[85%]"
            >
              <SheetTitle className="sr-only">{t('contentsHeading')}</SheetTitle>
              <ContentsSidebar
                {...sidebarProps}
                collapsed={false}
                onToggleCollapse={() => setDrawerItemId(null)}
                className="min-h-0 w-full flex-1 border-r-0"
              />
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <ContentsSidebar
          {...sidebarProps}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
        />
      )}
      <main className="flex flex-1 flex-col overflow-hidden bg-(--ssz-bg-base)">
        <ReaderTopBar
          courseHref={`/student/courses/${courseId}`}
          unitPosition={activeUnit?.position ?? 0}
          levelTitle={sidebarLevels.find((l) => l.active)?.title}
          unitTitle={activeUnit?.title}
          itemKind={activeKind}
          itemTitle={activeTitle}
          {...(avatarName ? { avatarName } : {})}
          {...(profile?.avatarUrl ? { avatarSrc: profile.avatarUrl } : {})}
          // A dialogue is understood by ear; theory of pronunciation has no place on it.
          theory={activeKind !== 'dialogue' && teachesTheory(courseInfo.targetLanguage)}
        />
        <ReaderRailProvider value={railValue}>
          <div className="flex flex-1 overflow-hidden">
            {/*
              The scroll lives on the inner div, not on this column, so the
              footer nav below it is pinned to the viewport instead of sitting
              at the end of the prose. On a six-minute text "next" was several
              screens down; the reader had to scroll past everything to leave
              the page even when they were done reading.
            */}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex-1 overflow-auto">
                <div className="mx-auto w-full px-4 py-6 sm:px-8 sm:py-8" style={{ maxWidth: effectiveMaxWidth }}>
                  {/* Tasks of a school that takes no new work are locked below; this says why. */}
                  {(practiceSection || activeKind === 'exercise') && (
                    <SchoolStatusBanner
                      audience="student"
                      status={courseInfo.schoolStatus}
                      closesAt={courseInfo.schoolClosesAt}
                      className="mb-6"
                    />
                  )}
                  <SchoolWritableProvider status={courseInfo.schoolStatus}>
                    {content}
                    {relatedKind && activeContentItem ? (
                      <RelatedMaterial
                        key={activeContentItem.contentId}
                        kind={relatedKind}
                        materialId={activeContentItem.contentId}
                        contents={contents}
                        courseId={courseId}
                        unitId={unitId}
                      />
                    ) : null}
                  </SchoolWritableProvider>
                </div>
              </div>
              {footer && (
                <LessonFooterNav
                  items={flatItems}
                  activeItemId={itemId}
                  nextUnit={nextUnit}
                  onNext={handleNext}
                />
              )}
            </div>
            {/*
              Always mounted, never conditionally rendered: it is the portal
              target, so a page's rail slot would have nowhere to go on the
              render that decides whether the column is occupied.
            */}
            <aside
              ref={setRailContainer}
              aria-label={t('railLabel')}
              className={cn(
                'shrink-0 overflow-y-auto border-l border-(--ssz-border-default) bg-surface',
                // 352px, and 384px once there is room to spare. The prose column
                // is capped by `effectiveMaxWidth` and centred, so on a wide
                // screen the extra width comes out of empty margin rather than
                // out of the measure — only at the rail's own 1280px breakpoint
                // is the trade real, and there the contents sidebar collapses.
                railOccupied ? 'block w-88 2xl:w-96' : 'hidden w-0',
              )}
            />
          </div>
        </ReaderRailProvider>
      </main>
    </div>
  );
}
