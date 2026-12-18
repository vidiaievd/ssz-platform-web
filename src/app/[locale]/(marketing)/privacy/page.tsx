import type { Metadata } from 'next';

import { LegalPlaceholder, legalMetadata } from '@/features/legal/legal-placeholder';
import type { Locale } from '@/lib/i18n/config';
import { PRIVACY_VERSION } from '@/lib/legal/versions';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return legalMetadata(locale, 'privacy');
}

export default function PrivacyPage() {
  return <LegalPlaceholder kind="privacy" version={PRIVACY_VERSION} />;
}
