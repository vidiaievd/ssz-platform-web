import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import type { Locale } from '@/lib/i18n/config';
import { readPublicCourses } from '@/features/marketing/components/course-cards';
import { JsonLd } from '@/features/marketing/components/json-ld';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES } from '@/features/marketing/routes';
import { courseListData } from '@/features/marketing/structured-data';
import { CatalogueClientView } from './catalogue-client';

/** Courses named in the list markup: the content service's largest page. */
const CATALOGUE_MARKUP_LIMIT = 50;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Content' });
  return pageMetadata(locale, MARKETING_ROUTES.catalogue, {
    title: t('catalogueTitle'),
    description: t('catalogueSubtitle'),
  });
}

export default async function CataloguePage() {
  const [t, locale, courses] = await Promise.all([
    getTranslations('Content'),
    getLocale(),
    readPublicCourses(CATALOGUE_MARKUP_LIMIT),
  ]);

  return (
    <section className="container mx-auto max-w-6xl px-4 py-10">
      <JsonLd data={courseListData(courses, locale as Locale)} />
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">{t('catalogueTitle')}</h1>
        <p className="text-muted-foreground mt-2">{t('catalogueSubtitle')}</p>
      </div>
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-10 w-96" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          </div>
        }
      >
        <CatalogueClientView />
      </Suspense>
    </section>
  );
}
