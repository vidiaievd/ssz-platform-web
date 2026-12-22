import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { LogIn } from 'lucide-react';

import { serverFetch } from '@/lib/api/server-fetcher';
import { readAccessToken } from '@/lib/auth/cookies';
import { AppError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Link } from '@/lib/i18n/navigation';
import { getTranslations } from 'next-intl/server';
import type { Container, ContainerItem } from '@/features/content/types';
import { CourseDetailView } from '@/features/student/components/course-detail-view';
import { getEnrollmentStatus } from '@/features/enrollment/api/get-enrollment-status';
import { JsonLd } from '@/features/marketing/components/json-ld';
import { ogImagePath } from '@/features/marketing/og';
import { socialMetadata } from '@/features/marketing/page-metadata';
import { courseData, coursePath } from '@/features/marketing/structured-data';
import type { Locale } from '@/lib/i18n/config';
import { localeAlternates, localePath } from '@/lib/seo';

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The catalogue card links by slug, falling back to the raw id for containers that don't have
// one (`container.slug ?? container.id`) — this route needs the matching fallback on the read side.
// Cached per request, so the metadata and the page share one read.
const readContainer = cache((slug: string) =>
  serverFetch<Container>({
    service: 'content',
    path: UUID_RE.test(slug) ? `/containers/${slug}` : `/containers/slug/${slug}`,
    anonymous: false,
  }),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  let container: Container;
  try {
    container = await readContainer(slug);
  } catch {
    // «Sign in to view» and «not found» are not pages to index.
    return { robots: { index: false } };
  }

  // One address per course: the id and the slug both open it.
  const path = coursePath(container);
  const title = container.title;
  const description = container.description ?? undefined;
  return {
    title,
    description,
    alternates: localeAlternates(locale as Locale, path),
    ...(await socialMetadata(locale as Locale, {
      title,
      description,
      url: localePath(locale as Locale, path),
      image: ogImagePath(locale as Locale, 'catalogue'),
    })),
  };
}

export default async function CatalogueContainerPage({ params }: Props) {
  const { locale, slug } = await params;
  const [t, tCommon] = await Promise.all([getTranslations('Content'), getTranslations('Common')]);

  let container: Container;
  try {
    container = await readContainer(slug);
  } catch (e) {
    if (e instanceof AppError && e.code === 'not_found') notFound();
    return (
      <section className="container mx-auto max-w-3xl px-4 py-16 text-center">
        <LogIn className="text-muted-foreground mx-auto mb-4 h-10 w-10" />
        <h1 className="text-xl font-semibold">{t('signInToView')}</h1>
        <p className="text-muted-foreground mt-2 text-sm">{t('signInToViewDescription')}</p>
        <Button asChild className="mt-6">
          <Link href="/login">{t('signIn')}</Link>
        </Button>
      </section>
    );
  }

  const token = await readAccessToken();
  const isAuthenticated = !!token;

  /* Fetch the syllabus items if a published version exists */
  let items: ContainerItem[] = [];
  if (container.currentPublishedVersionId) {
    try {
      items = await serverFetch<ContainerItem[]>({
        service: 'content',
        path: `/containers/${container.id}/versions/${container.currentPublishedVersionId}/items`,
        anonymous: !isAuthenticated,
      });
    } catch {
      // syllabus unavailable — render without items
    }
  }

  // An enrolled learner is offered to continue, not to enrol a second time.
  const isEnrolled = isAuthenticated && (await getEnrollmentStatus()).includes(container.id);

  return (
    <>
      {container.containerType === 'course' && container.visibility === 'public' ? (
        <JsonLd data={courseData(container, locale as Locale, tCommon('appName'))} />
      ) : null}
      <CourseDetailView
        container={container}
        items={items}
        isEnrolled={isEnrolled}
        gatedMode="preview"
      />
    </>
  );
}
