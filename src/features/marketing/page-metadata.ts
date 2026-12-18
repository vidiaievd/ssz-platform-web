import type { Metadata } from 'next';

import type { Locale } from '@/lib/i18n/config';
import { localeAlternates } from '@/lib/seo';

import type { MarketingPath } from './routes';

/**
 * Title, description, canonical link and `hreflang` of one public page (spec 20 §6 «Поиск»). The
 * title goes through the root layout's template (`%s · <appName>`). Social images come with step 10
 * of the spec; until then the root layout's Open Graph defaults stand.
 */
export function pageMetadata(
  locale: Locale,
  path: MarketingPath,
  meta: { title: string; description: string },
): Metadata {
  return {
    title: meta.title,
    description: meta.description,
    alternates: localeAlternates(locale, path),
  };
}
