import type { MetadataRoute } from 'next';

import { listPublicSchools } from '@/features/discovery/api/get-schools.server';
import {
  MARKETING_ROUTES,
  SITEMAP_PRIORITY,
  type MarketingRoute,
} from '@/features/marketing/routes';
import { LOCALES } from '@/lib/i18n/config';
import { languageAlternates, localePath, siteUrl } from '@/lib/seo';

// Schools open and close their public pages; an hour behind is close enough for a crawler.
export const revalidate = 3600;

function entriesFor(path: string, priority: number): MetadataRoute.Sitemap {
  const origin = siteUrl().origin;
  const languages = languageAlternates(path, true);
  return LOCALES.map((locale) => ({
    url: origin + localePath(locale, path),
    changeFrequency: 'weekly',
    priority,
    alternates: { languages },
  }));
}

/*
  Only what an anonymous visitor can open: every page of the public site (`MARKETING_ROUTES`, the
  list the header and footer link to) and the schools' public pages. A catalogue course page asks
  for a sign-in, so the catalogue is listed, its courses are not.
*/
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = Object.keys(MARKETING_ROUTES) as MarketingRoute[];
  const entries = routes.flatMap((route) =>
    entriesFor(MARKETING_ROUTES[route], SITEMAP_PRIORITY[route]),
  );

  // organization-service down must not take the whole sitemap with it — the static part stands.
  let schoolSlugs: string[] = [];
  try {
    schoolSlugs = (await listPublicSchools()).map((school) => school.schoolSlug);
  } catch {
    schoolSlugs = [];
  }

  return [
    ...entries,
    ...schoolSlugs.flatMap((slug) => entriesFor(`/s/${encodeURIComponent(slug)}`, 0.6)),
  ];
}
