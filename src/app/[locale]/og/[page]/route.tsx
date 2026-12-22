import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { ImageResponse } from 'next/og';

import { isMarketingRoute, OG_SIZE } from '@/features/marketing/og';
import type { MarketingRoute } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';
import { routing } from '@/lib/i18n/routing';

/*
  The picture a shared link shows (spec 20 §6 «Поиск»): the mark, the name and the page's own
  headline, one per page and language. The fonts are files of this repository (Noto Sans, OFL):
  the site loads nothing from foreign addresses, and Cyrillic must not depend on a download.
*/

// Colours of `docs/brand/identity.md` §3; CSS variables do not reach the image renderer.
const COLORS = {
  background: '#faf8f5',
  text: '#111e19',
  primary: '#017c5d',
  accent: '#cfa75c',
} as const;

/** The heading of each page, with explicit keys (spec 20 §6). */
async function headline(locale: Locale, page: MarketingRoute): Promise<string> {
  switch (page) {
    case 'home':
      return (await getTranslations({ locale, namespace: 'MarketingHome' }))('hero.headline');
    case 'features':
      return (await getTranslations({ locale, namespace: 'MarketingFeatures' }))('hero.headline');
    case 'pronunciation':
      return (await getTranslations({ locale, namespace: 'MarketingPronunciation' }))(
        'hero.headline',
      );
    case 'feedback':
      return (await getTranslations({ locale, namespace: 'MarketingFeedback' }))('hero.headline');
    case 'memory':
      return (await getTranslations({ locale, namespace: 'MarketingMemory' }))('hero.headline');
    case 'catalogue':
      return (await getTranslations({ locale, namespace: 'Content' }))('catalogueTitle');
    case 'tutors':
      return (await getTranslations({ locale, namespace: 'MarketingTutors' }))('hero.headline');
    case 'schools':
      return (await getTranslations({ locale, namespace: 'MarketingSchools' }))('hero.headline');
    case 'pricing':
      return (await getTranslations({ locale, namespace: 'MarketingPricing' }))('hero.headline');
    case 'about':
      return (await getTranslations({ locale, namespace: 'MarketingAbout' }))('hero.headline');
    case 'faq':
      return (await getTranslations({ locale, namespace: 'MarketingFaq' }))('hero.headline');
    case 'privacy':
      return (await getTranslations({ locale, namespace: 'MarketingLegal' }))('privacy.title');
    case 'terms':
      return (await getTranslations({ locale, namespace: 'MarketingLegal' }))('terms.title');
    case 'cookies':
      return (await getTranslations({ locale, namespace: 'MarketingLegal' }))('cookies.title');
    case 'discover':
      return (await getTranslations({ locale, namespace: 'Discovery' }))('pageTitle');
  }
}

function font(file: string) {
  return readFile(join(process.cwd(), 'src/assets/fonts/og', file));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; page: string }> },
) {
  const { locale, page } = await params;
  if (!hasLocale(routing.locales, locale) || !isMarketingRoute(page)) {
    return new Response('Not found', { status: 404 });
  }

  const [title, common, regular, bold] = await Promise.all([
    headline(locale, page),
    getTranslations({ locale, namespace: 'Common' }),
    font('NotoSans-Regular.ttf'),
    font('NotoSans-Bold.ttf'),
  ]);

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 80,
        background: COLORS.background,
        color: COLORS.text,
        fontFamily: 'Noto Sans',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        {/* The mark of `docs/brand/logo/mark.svg`. */}
        <svg width="96" height="96" viewBox="0 0 64 64">
          <path
            d="M14 8h36a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10H27l-11 9v-9h-2A10 10 0 0 1 4 40V18A10 10 0 0 1 14 8z"
            fill={COLORS.primary}
          />
          <path
            d="M12 29c2.2-11 4.6-11 6.8 0s4.6 8 6.8 0 3.8-4.5 5.6 0 3.2 2 4.6 0H45"
            fill="none"
            stroke={COLORS.background}
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="29" r="4" fill={COLORS.accent} />
        </svg>
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 700 }}>{common('appName')}</div>
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: title.length > 50 ? 60 : 72,
          fontWeight: 700,
          lineHeight: 1.2,
        }}
      >
        {title}
      </div>
      <div style={{ display: 'flex', width: 160, height: 12, background: COLORS.primary }} />
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: 'Noto Sans', data: regular, weight: 400, style: 'normal' },
        { name: 'Noto Sans', data: bold, weight: 700, style: 'normal' },
      ],
      headers: { 'Cache-Control': 'public, max-age=3600' },
    },
  );
}
