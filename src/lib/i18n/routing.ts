import { defineRouting } from 'next-intl/routing';

import { DEFAULT_LOCALE, LOCALES } from './config';

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'always',
  // The middleware's own `Link` header points `x-default` at the unprefixed path, against the
  // `/en/…` of the pages and the sitemap (`src/lib/seo.ts`): one source of `hreflang` only.
  alternateLinks: false,
});
