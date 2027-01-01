/**
 * schema.org markup of the public site (spec 20 §6 «Поиск»): the organisation, the courses and the
 * priced offers. The questions have their own builder (`components/faq-list.tsx`). Only what the
 * page itself says goes in — nothing invented, no ratings.
 */
import type { Locale } from '@/lib/i18n/config';
import { localePath, siteUrl } from '@/lib/seo';

import { CURRENCY, type MarketingPlan } from './pricing';
import { MARKETING_ROUTES } from './routes';

type Node = Record<string, unknown>;

const CONTEXT = 'https://schema.org';

function absolute(path: string): string {
  return siteUrl().origin + path;
}

function organization(name: string): Node {
  return {
    '@type': 'Organization',
    name,
    url: siteUrl().origin,
    logo: absolute('/brand/mark-512.png'),
  };
}

export function organizationData(name: string, description: string): Node {
  return { '@context': CONTEXT, ...organization(name), description };
}

export type StructuredCourse = {
  id: string;
  slug: string | null;
  title: string;
  description?: string | null;
  targetLanguage: string;
  difficultyLevel: string;
};

/** The address of a course's page without the locale — the card links the same way. */
export function coursePath(course: Pick<StructuredCourse, 'id' | 'slug'>): string {
  return `${MARKETING_ROUTES.catalogue}/${course.slug ?? course.id}`;
}

export function courseData(course: StructuredCourse, locale: Locale, siteName: string): Node {
  return {
    '@context': CONTEXT,
    '@type': 'Course',
    name: course.title,
    // Google asks for a description; a course without one is described by its title.
    description: course.description || course.title,
    url: absolute(localePath(locale, coursePath(course))),
    teaches: course.targetLanguage,
    educationalLevel: course.difficultyLevel,
    provider: organization(siteName),
  };
}

export function courseListData(courses: readonly StructuredCourse[], locale: Locale): Node | null {
  if (courses.length === 0) return null;
  return {
    '@context': CONTEXT,
    '@type': 'ItemList',
    itemListElement: courses.map((course, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absolute(localePath(locale, coursePath(course))),
    })),
  };
}

export type OfferedPlan = { plan: MarketingPlan; name: string; description: string };

/**
 * Only the free plans are offered to search engines (OQ-175): a paid plan cannot be bought yet, its
 * price is preliminary and would outlive the page in search results. When payment is built (plan
 * 91, phase 3), the paid offers come back here.
 */
export function offersData(plans: readonly OfferedPlan[], locale: Locale, image: string): Node {
  const url = absolute(localePath(locale, MARKETING_ROUTES.pricing));
  return {
    '@context': CONTEXT,
    '@graph': plans
      .filter(({ plan }) => plan.price?.month === 0)
      .map(({ name, description }) => ({
        '@type': 'Product',
        name,
        description,
        image: absolute(image),
        offers: {
          '@type': 'Offer',
          url,
          price: 0,
          priceCurrency: CURRENCY,
          availability: `${CONTEXT}/InStock`,
        },
      })),
  };
}

/** `<` is escaped so a title or description cannot close the script. */
export function jsonLdString(data: Node): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
