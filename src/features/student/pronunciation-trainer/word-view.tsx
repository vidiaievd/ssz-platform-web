'use client';

import { useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { tabOfAtom, useTheory } from '@/features/pronunciation-theory';
import { cn } from '@/lib/utils';

import { DualWave, type DualWaveProps } from './dual-wave';
import { SoundTiles } from './sound-tiles';

/*
 * What is drawn under a word: «Sounds» tiles or the «Wave» (platform plan 91, Ф4 / W1; OQ-145).
 *
 * «Sounds» is the default; a view shows only if there is data for it — the tiles need at least one
 * sound timed on either track, the wave needs peaks — and a lone view has no switch. The choice is
 * kept on this device.
 */

export type WordViewKind = 'sounds' | 'wave';

const KEY = 'ssz:pronunciation:word-view';
const listeners = new Set<() => void>();

export function readWordView(): WordViewKind | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'sounds' || v === 'wave' ? v : null;
  } catch {
    return null;
  }
}

function rememberWordView(view: WordViewKind): void {
  try {
    window.localStorage.setItem(KEY, view);
  } catch {
    // No storage: the choice lasts until the page is left.
  }
  memory = view;
  listeners.forEach((l) => l());
}

let memory: WordViewKind | null = null;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Which views the two tracks have data for. */
export function viewsOf(props: Pick<DualWaveProps, 'reference' | 'attempt'>): WordViewKind[] {
  const tracks = [props.reference, props.attempt].filter((t) => t !== null);
  const out: WordViewKind[] = [];
  if (tracks.some((t) => t.marks.length > 0)) out.push('sounds');
  if (tracks.some((t) => t.peaks.length > 0)) out.push('wave');
  return out;
}

export interface WordViewProps extends DualWaveProps {
  onOpenSound?: (atomId: string) => void;
}

export function WordView({ onOpenSound, ...wave }: WordViewProps) {
  const t = useTranslations('ExerciseRunner.readAloud.trainer');
  const locale = useLocale();
  const theory = useTheory();
  // A tile opens the theory of its sound over the step, with the sound's card a link away (plan 91-pronunciation,
  // Ф6 / T3); a sound the theory does not name opens its card in a new tab, so the step stays (Ф4).
  const openCard =
    onOpenSound ??
    ((atomId: string) =>
      tabOfAtom(atomId) !== null
        ? theory.open({ atomId, withCard: true })
        : window.open(
            `/${locale}/student/pronunciation/sound/${encodeURIComponent(atomId)}`,
            '_blank',
            'noopener',
          ));
  const chosen = useSyncExternalStore(
    subscribe,
    () => memory ?? readWordView(),
    () => null,
  );
  const views = viewsOf(wave);
  const view: WordViewKind | null =
    chosen !== null && views.includes(chosen) ? chosen : (views[0] ?? null);

  // Nothing has data yet (a wave with no peaks): the wave component draws what there is.
  if (view === null || view === 'wave') {
    return (
      <div className="flex flex-col gap-2">
        {views.length > 1 && <Switch view="wave" views={views} t={t} />}
        <DualWave {...wave} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {views.length > 1 && <Switch view={view} views={views} t={t} />}
      <SoundTiles
        reference={wave.reference}
        attempt={wave.attempt}
        playing={wave.playing}
        onPlay={wave.onPlay}
        onOpenSound={openCard}
        disabled={wave.disabled}
      />
      {theory.element}
    </div>
  );
}

function Switch({
  view,
  views,
  t,
}: {
  view: WordViewKind;
  views: WordViewKind[];
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <div
      role="group"
      aria-label={t('view.label')}
      className="flex gap-1 self-start"
      data-testid="word-view-switch"
    >
      {views.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => rememberWordView(v)}
          className={cn(
            'rounded-full border px-3 py-0.5 text-xs',
            view === v
              ? 'border-(--ssz-color-primary-500) bg-(--ssz-color-primary-50) font-semibold text-(--ssz-color-primary-700)'
              : 'border-(--ssz-border-default) text-(--ssz-text-muted)',
          )}
        >
          {t(`view.${v}`)}
        </button>
      ))}
    </div>
  );
}

/** Test seam: forget the choice made in this page. */
export function resetWordView(): void {
  memory = null;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to remove.
  }
  listeners.forEach((l) => l());
}
