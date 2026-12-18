import type { Metadata } from 'next';

import { LegalPlaceholder, legalMetadata } from '@/features/legal/legal-placeholder';
import type { Locale } from '@/lib/i18n/config';
import { TERMS_VERSION } from '@/lib/legal/versions';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return legalMetadata(locale, 'terms');
}

export default function TermsPage() {
  return <LegalPlaceholder kind="terms" version={TERMS_VERSION} />;
}
