import { getTranslations } from 'next-intl/server';

type Props = {
  kind: 'terms' | 'privacy';
  version: string;
};

/**
 * `/terms` and `/privacy` until plan 91, phase 6 brings the real texts (plan 97, Р8). The version
 * shown is the one a registration records — the page and the consent never disagree.
 */
export async function LegalPlaceholder({ kind, version }: Props) {
  const t = await getTranslations('Marketing.Legal');
  return (
    <article className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold text-(--ssz-text-primary)">{t(`${kind}.title`)}</h1>
      <p className="mt-1 text-sm text-(--ssz-text-muted)">{t('version', { version })}</p>
      <p className="mt-6 leading-relaxed text-(--ssz-text-secondary)">{t('draft')}</p>
      <p className="mt-4 leading-relaxed text-(--ssz-text-secondary)">{t(`${kind}.summary`)}</p>
    </article>
  );
}
