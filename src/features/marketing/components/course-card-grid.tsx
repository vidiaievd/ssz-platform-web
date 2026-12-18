import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Link } from '@/lib/i18n/navigation';

import { MARKETING_ROUTES } from '../routes';

/** What a course card needs — a slice of the content service's container. */
export type MarketingCourse = {
  id: string;
  slug: string | null;
  title: string;
  description?: string | null;
  targetLanguage: string;
  difficultyLevel: string;
  lessonCount?: number;
  /**
   * Lessons of the published course a visitor opens without paying — sent by the catalogue list
   * (plan 91, OQ-153 (б)); null or absent on anything but a published course.
   */
  freeLessonCount?: number | null;
};

/** The course's language in the reader's own language («norsk», «норвежский»); the code if unknown. */
function languageName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Public courses as cards linking to their catalogue page (spec 20 §3.2). Drawn from data given;
 * `CourseCards` fetches it on the server. With no courses it draws nothing. A course with free
 * lessons says how many (OQ-153 (б)); the button stays «Open the course».
 */
export function CourseCardGrid({ courses }: { courses: readonly MarketingCourse[] }) {
  const t = useTranslations('Marketing.blocks.courses');
  const locale = useLocale();
  if (courses.length === 0) return null;
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((course) => (
        <li key={course.id}>
          <article className="relative flex h-full flex-col rounded-2xl border border-border bg-surface p-6 shadow-(--ssz-shadow-sm) transition-shadow focus-within:shadow-focus-primary hover:shadow-(--ssz-shadow-md)">
            <div className="flex flex-wrap items-center gap-2 text-xs text-(--ssz-text-secondary)">
              <Badge variant="level">{course.difficultyLevel}</Badge>
              <span>{languageName(course.targetLanguage, locale)}</span>
              {course.lessonCount ? (
                <span>· {t('lessons', { count: course.lessonCount })}</span>
              ) : null}
              {course.freeLessonCount ? (
                <Badge variant="success">
                  {t('freeLessons', { count: course.freeLessonCount })}
                </Badge>
              ) : null}
            </div>
            <h3 className="mt-3 text-lg font-bold text-(--ssz-text-primary)">{course.title}</h3>
            {course.description ? (
              <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-(--ssz-text-secondary)">
                {course.description}
              </p>
            ) : (
              <div className="flex-1" />
            )}
            <Link
              href={`${MARKETING_ROUTES.catalogue}/${course.slug ?? course.id}`}
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
            >
              {t('open')}
              <span className="sr-only">: {course.title}</span>
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </article>
        </li>
      ))}
    </ul>
  );
}
