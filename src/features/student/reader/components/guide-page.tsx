'use client';

import { useTranslations } from 'next-intl';

import { buildGlossaryIndex, ErrorState, LearningSkeleton, LessonProse } from '@/features/learning';
import { useBestLessonVariant, useLesson, useLessonParagraphs } from '@/features/content';
import { useMyStudentProfile } from '@/features/profile';

export interface GuidePageProps {
  lessonId: string;
  unitPosition: number;
  courseTitle: string;
  cefrLevel: string;
}

/** Module-level so the prose does not re-render on an identity change alone. */
const EMPTY_GLOSSARY = buildGlossaryIndex([]);

/**
 * An explanation of how the course or the day works (plan 903), in the learner's own language.
 *
 * It is not a text to practise on, so none of the reading tools of `TextLessonPage` are here:
 * no reading modes, no narration, no word lookup, no second pass. The reader's «Next» closes it.
 */
export function GuidePage({ lessonId, unitPosition, courseTitle, cefrLevel }: GuidePageProps) {
  const t = useTranslations('Learning.reader.text.page');
  const tContent = useTranslations('Content');

  const lesson = useLesson(lessonId);
  const profile = useMyStudentProfile();
  const nativeLanguage = profile.data?.nativeLanguage ?? undefined;
  const profileReady = !profile.isLoading && !!nativeLanguage;
  const variant = useBestLessonVariant(lessonId, nativeLanguage ?? '', cefrLevel, profileReady);
  const paragraphs = useLessonParagraphs(lessonId, variant.data?.id);

  if (
    lesson.isLoading ||
    profile.isLoading ||
    (profileReady && variant.isLoading) ||
    paragraphs.isLoading
  ) {
    return <LearningSkeleton variant="card" rows={4} />;
  }

  if (lesson.isError || !lesson.data || variant.isError || paragraphs.isError) {
    return (
      <ErrorState
        onRetry={() => {
          lesson.refetch();
          if (profileReady) variant.refetch();
          if (variant.data) paragraphs.refetch();
        }}
      />
    );
  }

  if (!variant.data) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 rounded-2xl border border-(--ssz-border-default) bg-surface px-6 py-16 text-center">
        <p className="text-lg font-medium text-(--ssz-text-primary)">{t('emptyTitle')}</p>
        <p className="text-sm text-(--ssz-text-muted)">{t('emptyBody')}</p>
      </div>
    );
  }

  return (
    <article>
      <div className="mb-1.5 text-[11px] font-bold tracking-wider text-(--ssz-color-primary-600) dark:text-(--ssz-text-accent) uppercase">
        {t('eyebrow', {
          unit: unitPosition,
          course: courseTitle,
          type: tContent('materialType.guide'),
        })}
      </div>
      <h1 className="font-reading mb-6 text-[29px] leading-[1.15] font-semibold tracking-tight text-(--ssz-text-primary)">
        {variant.data.displayTitle || lesson.data.title}
      </h1>
      <div className="flex flex-col gap-6">
        {(paragraphs.data ?? []).map((p, i) => (
          // `authoredVocabulary` with no spans keeps the prose plain: these are not words to learn.
          <LessonProse key={i} text={p.target} glossary={EMPTY_GLOSSARY} authoredVocabulary />
        ))}
      </div>
    </article>
  );
}
