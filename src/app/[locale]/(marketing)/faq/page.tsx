import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getCurrentUserOrGuest } from '@/features/auth/api/get-current-user-or-guest';
import { actionsForViewer } from '@/features/marketing/actions';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { faqJsonLd, FaqList } from '@/features/marketing/components/faq-list';
import { MarketingSection } from '@/features/marketing/components/marketing-section';
import { PageHero } from '@/features/marketing/components/page-hero';
import { FAQ_GROUPS, readFaq } from '@/features/marketing/faq';
import { pageMetadata } from '@/features/marketing/page-metadata';
import { CONTACT_PATH, MARKETING_ROUTES } from '@/features/marketing/routes';
import type { Locale } from '@/lib/i18n/config';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'MarketingFaq' });
  return pageMetadata(locale, MARKETING_ROUTES.faq, {
    title: t('meta.title'),
    description: t('meta.description'),
  });
}

/**
 * Questions and answers (spec 20 §4.8): four groups from the one list in `faq.ts`, the same
 * answers the home, pricing and teacher pages show. One FAQPage markup for the whole page.
 */
export default async function FaqPage() {
  const [t, tNav, user, groups] = await Promise.all([
    getTranslations('MarketingFaq'),
    getTranslations('Marketing.nav'),
    getCurrentUserOrGuest(),
    Promise.all(
      FAQ_GROUPS.map(async (group) => ({ id: group.id, items: await readFaq(group.ids) })),
    ),
  ]);
  // Explicit keys, never template strings (spec 20 §6).
  const headings: Record<(typeof FAQ_GROUPS)[number]['id'], string> = {
    study: t('groups.study'),
    check: t('groups.check'),
    pay: t('groups.pay'),
    teach: t('groups.teach'),
  };
  const viewer = user ? { roles: user.roles } : null;
  const actions = actionsForViewer(
    [{ label: t('band.action'), href: CONTACT_PATH }],
    viewer,
    tNav('toDashboard'),
  );

  return (
    <>
      <PageHero headline={t('hero.headline')} subline={t('hero.subline')} actions={[]} />
      {groups.map((group, index) => (
        <MarketingSection
          key={group.id}
          id={group.id}
          tone={index % 2 === 0 ? 'tinted' : 'plain'}
          heading={headings[group.id]}
        >
          <FaqList items={group.items} jsonLd={false} />
        </MarketingSection>
      ))}
      <script
        type="application/ld+json"
        // Built from our own strings; `faqJsonLd` escapes `<`.
        dangerouslySetInnerHTML={{ __html: faqJsonLd(groups.flatMap((group) => group.items)) }}
      />
      <CtaBand headline={t('band.headline')} subline={t('band.subline')} actions={actions} />
    </>
  );
}
