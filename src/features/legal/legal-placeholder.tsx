import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';

import { pageMetadata } from '@/features/marketing/page-metadata';
import { MARKETING_ROUTES } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

export type LegalKind = 'terms' | 'privacy' | 'cookies';

type Translate = Awaited<ReturnType<typeof getTranslations<'MarketingLegal'>>>;
type Section = { id: string; title: string; body: string };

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

/** The sections of each text, in order (spec 20 §4.9: the privacy policy must cover voice, providers, retention, deletion). */
function sectionsOf(kind: LegalKind, t: Translate): Section[] {
  switch (kind) {
    case 'privacy':
      return [
        {
          id: 'data',
          title: t('sections.privacy.data.title'),
          body: t('sections.privacy.data.body'),
        },
        {
          id: 'voice',
          title: t('sections.privacy.voice.title'),
          body: t('sections.privacy.voice.body'),
        },
        {
          id: 'providers',
          title: t('sections.privacy.providers.title'),
          body: t('sections.privacy.providers.body'),
        },
        {
          id: 'retention',
          title: t('sections.privacy.retention.title'),
          body: t('sections.privacy.retention.body'),
        },
        {
          id: 'rights',
          title: t('sections.privacy.rights.title'),
          body: t('sections.privacy.rights.body'),
        },
        {
          id: 'contact',
          title: t('sections.privacy.contact.title'),
          body: t('sections.privacy.contact.body'),
        },
      ];
    case 'terms':
      return [
        {
          id: 'service',
          title: t('sections.terms.service.title'),
          body: t('sections.terms.service.body'),
        },
        {
          id: 'account',
          title: t('sections.terms.account.title'),
          body: t('sections.terms.account.body'),
        },
        {
          id: 'materials',
          title: t('sections.terms.materials.title'),
          body: t('sections.terms.materials.body'),
        },
        { id: 'ai', title: t('sections.terms.ai.title'), body: t('sections.terms.ai.body') },
        {
          id: 'payment',
          title: t('sections.terms.payment.title'),
          body: t('sections.terms.payment.body'),
        },
        {
          id: 'changes',
          title: t('sections.terms.changes.title'),
          body: t('sections.terms.changes.body'),
        },
      ];
    case 'cookies':
      return [
        {
          id: 'needed',
          title: t('sections.cookies.needed.title'),
          body: t('sections.cookies.needed.body'),
        },
        {
          id: 'none',
          title: t('sections.cookies.none.title'),
          body: t('sections.cookies.none.body'),
        },
        {
          id: 'control',
          title: t('sections.cookies.control.title'),
          body: t('sections.cookies.control.body'),
        },
      ];
  }
}

export async function legalMetadata(locale: Locale, kind: LegalKind): Promise<Metadata> {
  const { title, summary } = await legalTexts(locale, kind);
  return pageMetadata(locale, MARKETING_ROUTES[kind], { title, description: summary });
}

/** `2026-12-03-draft` → the date part; a version that does not start with a date shows no date. */
function revisionDate(version: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(version);
  return match ? new Date(`${match[1]}T00:00:00Z`) : null;
}

type Props = {
  kind: LegalKind;
  version: string;
};

/**
 * `/terms`, `/privacy` and `/cookies` (spec 20 §4.9): a title, the revision date, a table of
 * contents and sections, marked «draft» until the owner and a lawyer write the texts (step 13 of the
 * spec). The date comes from the version a registration records for terms and privacy, so the page
 * and the consent never disagree. The sections list what the text must cover; their wording is a
 * placeholder.
 */
export async function LegalPlaceholder({ kind, version }: Props) {
  const [{ title, summary, t }, format] = await Promise.all([
    legalTexts(undefined, kind),
    getFormatter(),
  ]);
  const sections = sectionsOf(kind, t);
  const revised = revisionDate(version);
  return (
    <article className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold text-(--ssz-text-primary)">{title}</h1>
      <p className="mt-1 text-sm text-(--ssz-text-muted)">
        {revised
          ? t('revised', {
              date: format.dateTime(revised, { dateStyle: 'long', timeZone: 'UTC' }),
            })
          : t('version', { version })}
        {' · '}
        <span className="font-medium">{t('draftBadge')}</span>
      </p>
      <p className="mt-6 leading-relaxed text-(--ssz-text-secondary)">{t('draft')}</p>
      <p className="mt-4 leading-relaxed text-(--ssz-text-secondary)">{summary}</p>

      <nav
        aria-labelledby="legal-toc"
        className="mt-8 rounded-2xl border border-border bg-subtle p-5"
      >
        <h2 id="legal-toc" className="text-sm font-semibold text-(--ssz-text-primary)">
          {t('toc')}
        </h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="rounded text-(--ssz-text-secondary) underline underline-offset-2 hover:text-(--ssz-text-primary) focus-visible:outline-none focus-visible:shadow-focus-primary"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-heading`}
          className="mt-10 scroll-mt-24"
        >
          <h2
            id={`${section.id}-heading`}
            className="text-lg font-semibold text-(--ssz-text-primary)"
          >
            {section.title}
          </h2>
          <p className="mt-2 leading-relaxed text-(--ssz-text-secondary)">{section.body}</p>
          <p className="mt-2 text-sm text-(--ssz-text-muted)">{t('draftSection')}</p>
        </section>
      ))}
    </article>
  );
}
