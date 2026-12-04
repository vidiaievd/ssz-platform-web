import { LegalPlaceholder } from '@/features/legal/legal-placeholder';
import { TERMS_VERSION } from '@/lib/legal/versions';

export default function TermsPage() {
  return <LegalPlaceholder kind="terms" version={TERMS_VERSION} />;
}
