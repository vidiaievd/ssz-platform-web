import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

export type LegalKind = 'terms' | 'privacy' | 'cookies';

async function legalTexts(locale: Locale | undefined, kind: LegalKind) {
  const t = locale
    ? await getTranslations({ locale, namespace: 'MarketingLegal' })
    : await getTranslations('MarketingLegal');
  // Explicit keys, never template strings (spec 20 §6).
  switch (kind) {
    case 'terms':
      return { title: t('terms.title'), summary: t('terms.summary'), t };
    case 'privacy':
      return { title: t('privacy.title'), summary: t('privacy.summary'), t };
    case 'cookies':
      return { title: t('cookies.title'), summary: t('cookies.summary'), t };
  }
}

export async function legalMetadata(locale: Locale, kind: LegalKind): Promise<Metadata> {
  const { title, summary } = await legalTexts(locale, kind);
  return pageMetadata(locale, MARKETING_ROUTES[kind], { title, description: summary });
}

type Props = {
  kind: LegalKind;
  version: string;
};

/**
 * `/terms`, `/privacy` and `/cookies` until plan 91, phase 6 brings the real texts (plan 97, Р8;
 * spec 20 §4.9: the frame now, marked «draft»). The version shown for terms and privacy is the one a
 * registration records — the page and the consent never disagree.
 */
export async function LegalPlaceholder({ kind, version }: Props) {
  const { title, summary, t } = await legalTexts(undefined, kind);
  return (
    <article className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold text-(--ssz-text-primary)">{title}</h1>
      <p className="mt-1 text-sm text-(--ssz-text-muted)">{t('version', { version })}</p>
      <p className="mt-6 leading-relaxed text-(--ssz-text-secondary)">{t('draft')}</p>
      <p className="mt-4 leading-relaxed text-(--ssz-text-secondary)">{summary}</p>
    </article>
  );
}
