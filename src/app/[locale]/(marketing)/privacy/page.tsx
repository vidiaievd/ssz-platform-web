import { LegalPlaceholder } from '@/features/legal/legal-placeholder';
import { PRIVACY_VERSION } from '@/lib/legal/versions';

export default function PrivacyPage() {
  return <LegalPlaceholder kind="privacy" version={PRIVACY_VERSION} />;
}
