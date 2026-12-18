/**
 * Every page of the public site (spec 20 §2, first wave), in one place: the header, the footer and
 * the sitemap read this list, so a page cannot be linked without being indexed or the other way
 * round. Paths carry no locale prefix — `Link` from `@/lib/i18n/navigation` adds it.
 */
export const MARKETING_ROUTES = {
  home: '/',
  features: '/features',
  pronunciation: '/features/pronunciation',
  feedback: '/features/feedback',
  memory: '/features/memory',
  catalogue: '/catalogue',
  tutors: '/for-tutors',
  schools: '/for-schools',
  pricing: '/pricing',
  about: '/about',
  faq: '/faq',
  privacy: '/privacy',
  terms: '/terms',
  cookies: '/cookies',
  // The school directory stays public but out of the menu: there are no schools on it yet (spec 20 §2).
  discover: '/discover',
} as const;

export type MarketingRoute = keyof typeof MARKETING_ROUTES;
export type MarketingPath = (typeof MARKETING_ROUTES)[MarketingRoute];

/** Where the site's buttons send a visitor who is not signed in. */
export const SIGN_UP_PATHS = {
  student: '/register/student',
  // Tutors create a workspace; creating a school is off the public path while the school side is
  // frozen (plan 97, Р7), so «For schools» reaches the tutor's form or «Write to us».
  tutor: '/register/tutor',
} as const;

export const SIGN_IN_PATH = '/login';

/** «Write to us» until the platform has an address on its own domain (spec 20, L8). */
export const CONTACT_PATH = `${MARKETING_ROUTES.about}#contact`;

/** Search-engine weight of each public page; the sitemap lists exactly these. */
export const SITEMAP_PRIORITY: Record<MarketingRoute, number> = {
  home: 1,
  features: 0.8,
  pronunciation: 0.8,
  feedback: 0.8,
  memory: 0.8,
  catalogue: 0.8,
  tutors: 0.8,
  schools: 0.7,
  pricing: 0.8,
  about: 0.5,
  faq: 0.6,
  discover: 0.4,
  privacy: 0.2,
  terms: 0.2,
  cookies: 0.2,
};

/** A signed-in visitor's «To my dashboard»: teachers to the school side, everyone else to learning. */
export function dashboardPathFor(roles: readonly string[]): string {
  return roles.some((role) => role === 'school_admin' || role === 'tutor')
    ? '/school'
    : '/student/dashboard';
}
