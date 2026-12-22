import type { Locale } from '@/lib/i18n/config';

import { MARKETING_ROUTES, type MarketingPath, type MarketingRoute } from './routes';

/** The size social networks expect of a link picture. */
export const OG_SIZE = { width: 1200, height: 630 } as const;

/** `og:locale` wants `language_TERRITORY`, not the bare locale code of the addresses. */
export const OG_LOCALES: Record<Locale, string> = {
  en: 'en_GB',
  nb: 'nb_NO',
  uk: 'uk_UA',
  ru: 'ru_RU',
};

export function isMarketingRoute(value: string): value is MarketingRoute {
  return Object.prototype.hasOwnProperty.call(MARKETING_ROUTES, value);
}

export function routeOfPath(path: MarketingPath): MarketingRoute {
  const routes = Object.keys(MARKETING_ROUTES) as MarketingRoute[];
  return routes.find((route) => MARKETING_ROUTES[route] === path) ?? 'home';
}

/** The link picture of one public page in one language — drawn by `app/[locale]/og/[page]`. */
export function ogImagePath(locale: Locale, route: MarketingRoute): string {
  return `/${locale}/og/${route}`;
}
