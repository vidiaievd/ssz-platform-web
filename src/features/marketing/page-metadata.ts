import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import type { Locale } from '@/lib/i18n/config';
import { localeAlternates, localePath } from '@/lib/seo';

import { OG_LOCALES, OG_SIZE, ogImagePath, routeOfPath } from './og';
import type { MarketingPath } from './routes';

/**
 * Title, description, canonical link, `hreflang` and the link picture of one public page (spec 20
 * §6 «Поиск»). The title goes through the root layout's template (`%s · <appName>`).
 */
export async function pageMetadata(
  locale: Locale,
  path: MarketingPath,
  meta: { title: string; description: string },
): Promise<Metadata> {
  return {
    title: meta.title,
    description: meta.description,
    alternates: localeAlternates(locale, path),
    ...(await socialMetadata(locale, {
      ...meta,
      url: localePath(locale, path),
      image: ogImagePath(locale, routeOfPath(path)),
    })),
  };
}

/**
 * Open Graph and Twitter fields. A page's `openGraph` replaces the layout's whole, so the site name
 * and the locale are repeated here.
 */
export async function socialMetadata(
  locale: Locale,
  page: { title: string; description?: string; url: string; image: string },
): Promise<Pick<Metadata, 'openGraph' | 'twitter'>> {
  const common = await getTranslations({ locale, namespace: 'Common' });
  const images = [{ url: page.image, ...OG_SIZE, alt: page.title }];

  return {
    openGraph: {
      type: 'website',
      siteName: common('appName'),
      locale: OG_LOCALES[locale],
      title: page.title,
      description: page.description,
      url: page.url,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: page.title,
      description: page.description,
      images,
    },
  };
}
