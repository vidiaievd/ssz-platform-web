import { useTranslations } from 'next-intl';

import type { SyllableArrow, ToneSyllables } from '../types';

const GLYPH: Record<SyllableArrow, string> = { up: '↗', down: '↘', level: '→' };

/**
 * The toneme as two syllables (plan 91, П-25; OQ-144 (в)): the stressed one and the next, an
 * arrow in each for where the voice goes — «as it should be» over «as you said it». Replaces
 * the two F0 curves, which a voiceless consonant broke and which looked different when the word
 * was accepted. The arrows are the server's; nothing is measured here.
 *
 * Only the second arrow is drawn — the step from the stressed syllable to the next, which is what tells
 * the tonemes apart. The first (the slope inside the stressed vowel) is a fall for either toneme and was
 * taken away as the approved theory teaches it (plan 91, OQ-148); the server still sends it.
 */
export function ToneSyllablesChart({ syllables }: { syllables: ToneSyllables }) {
  const t = useTranslations('Pronunciation.syllables');
  const heads = syllables.labels ?? [t('syllable', { n: 1 }), t('syllable', { n: 2 })];
  const row = (label: string, arrows: [SyllableArrow, SyllableArrow], strong: boolean) => (
    <tr>
      <th scope="row" className="pr-3 text-left text-xs font-normal text-(--ssz-text-muted)">
        {label}
      </th>
      {arrows.map((a, i) => (
        <td key={i} className="px-3 text-center">
          {i === 1 && (
            <>
              <span
                aria-hidden="true"
                className={`text-2xl leading-none ${strong ? 'text-(--ssz-color-primary-600)' : 'text-(--ssz-text-secondary)'}`}
              >
                {GLYPH[a]}
              </span>
              <span className="sr-only">{t(a)}</span>
            </>
          )}
        </td>
      ))}
    </tr>
  );

  return (
    <table className="w-fit border-separate border-spacing-y-1">
      <caption className="mb-1 text-left text-xs text-(--ssz-text-muted)">{t('caption')}</caption>
      <thead>
        <tr>
          <td />
          {heads.map((h, i) => (
            <th
              key={i}
              scope="col"
              className="px-3 text-center text-sm font-medium text-(--ssz-text-primary)"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {row(t('model'), syllables.reference, false)}
        {row(t('yours'), syllables.learner, true)}
      </tbody>
    </table>
  );
}
