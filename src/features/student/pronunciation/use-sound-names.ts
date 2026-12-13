'use client';

import { useLocale } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

/** `nb:kj` → `kj` — what a sound is called until its card has answered (or when it never does). */
export const familyOf = (atomId: string) => atomId.split(':')[1] ?? atomId;

/**
 * How a learner reads a sound (plan 91, 1.8-100): the catalogue's title in the interface language with
 * the IPA after it — «Звук ø [ø œ]» — never the atom's code. `null` when the card says neither.
 */
export function soundName(card: unknown): string | null {
  if (typeof card !== 'object' || card === null) return null;
  const r = card as Record<string, unknown>;
  const title = typeof r.title === 'string' && r.title.trim() !== '' ? r.title.trim() : null;
  if (title === null) return null;
  const ipa = typeof r.ipa === 'string' ? r.ipa.trim() : '';
  return ipa === '' ? title : `${title} [${ipa}]`;
}

/** One card read per (locale, atom) for the page's life; a failed read is asked again next time. */
const cache = new Map<string, Promise<string | null>>();

function nameOf(atomId: string, locale: string): Promise<string | null> {
  const key = `${locale}|${atomId}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(`/api/sound-atoms/${encodeURIComponent(atomId)}?locale=${encodeURIComponent(locale)}`)
      .then(async (res) => (res.ok ? soundName(await res.json().catch(() => null)) : null))
      .catch(() => null)
      .then((name) => {
        if (name === null) cache.delete(key);
        return name;
      });
    cache.set(key, pending);
  }
  return pending;
}

/** Test seam: forget what was read. */
export function resetSoundNames(): void {
  cache.clear();
}

/**
 * Names of the sounds a screen shows, read from their cards (content-service, cached there too).
 * Returns a lookup that falls back on the family code while a card is on its way or failed.
 */
export function useSoundNames(atomIds: readonly string[]): (atomId: string) => string {
  const locale = useLocale();
  const ids = useMemo(() => [...new Set(atomIds)].sort(), [atomIds]);
  const idsKey = ids.join(',');
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    let live = true;
    for (const atomId of ids) {
      void nameOf(atomId, locale).then((name) => {
        if (live && name !== null) setNames((prev) => (prev[`${locale}|${atomId}`] === name ? prev : { ...prev, [`${locale}|${atomId}`]: name }));
      });
    }
    return () => {
      live = false;
    };
    // `idsKey` stands for `ids`: a new array with the same atoms asks nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, locale]);

  return (atomId: string) => names[`${locale}|${atomId}`] ?? familyOf(atomId);
}
