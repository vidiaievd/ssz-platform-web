'use client';

import { cn } from '@/lib/utils';

import type { WaveTrack } from './dual-wave';
import type { SoundMark } from './waves';

/*
 * «Sounds» — what stands under a word instead of a wave (platform plan 91, Ф4 / W1; OQ-145 (а)).
 *
 * Tiles in the order the sounds were said, the width of each in proportion to its share of the word
 * (a long vowel is a wide tile), the colour by Azure's score; the reference's row above the learner's.
 * The same two tracks as `DualWave`, so a screen switches between the views without new data. A
 * sound's card opens from its tile when the server named the sound (`atomId`).
 */

/** At or above: clear; below `WEAK_BELOW` (waves.ts): unclear; between: nearly. */
const CLEAR_FROM = 80;

export type TileTone = 'clear' | 'near' | 'weak' | 'plain';

export function toneOf(mark: SoundMark): TileTone {
  if (mark.accuracy === undefined || mark.accuracy === null) return mark.weak ? 'weak' : 'plain';
  if (mark.weak || mark.accuracy < 60) return 'weak';
  return mark.accuracy >= CLEAR_FROM ? 'clear' : 'near';
}

const TONE_STYLE: Record<TileTone, { background: string; color: string }> = {
  clear: { background: 'var(--ssz-color-success-100)', color: 'var(--ssz-color-success-700)' },
  near: { background: 'var(--ssz-color-warning-50)', color: 'var(--ssz-text-primary)' },
  weak: { background: 'var(--ssz-color-warning-100)', color: 'var(--ssz-color-warning-700)' },
  plain: { background: 'var(--ssz-bg-muted)', color: 'var(--ssz-text-primary)' },
};

/** The tile's flex-grow: the sound's length, never so small that its symbol is cut. */
export const MIN_GROW_MS = 60;
export function growOf(mark: SoundMark): number {
  return Math.max(MIN_GROW_MS, mark.durationMs);
}

export interface SoundTilesProps {
  reference: WaveTrack | null;
  attempt: WaveTrack | null;
  playing: string | null;
  onPlay: (key: string) => void;
  /** Opens the card of a sound (`nb:kj`). */
  onOpenSound?: (atomId: string) => void;
  disabled?: boolean;
}

export function SoundTiles({
  reference,
  attempt,
  playing,
  onPlay,
  onOpenSound,
  disabled = false,
}: SoundTilesProps) {
  return (
    <div className="flex flex-col gap-3" data-testid="sound-tiles">
      {[reference, attempt].map((track) =>
        track === null ? null : (
          <div key={track.key} className="flex flex-col gap-1">
            <button
              type="button"
              aria-label={track.label}
              aria-pressed={playing === track.key}
              disabled={disabled}
              onClick={() => onPlay(track.key)}
              data-testid={`wave-${track.key}`}
              className={cn(
                'self-start rounded-(--ssz-radius-sm) text-left text-xs text-(--ssz-text-muted) underline-offset-2 hover:underline',
                'focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none disabled:opacity-60',
                playing === track.key && 'font-semibold text-(--ssz-text-primary)',
              )}
            >
              {playing === track.key ? '■ ' : '▶ '}
              {track.label}
            </button>
            <ul
              className="m-0 flex list-none gap-1 p-0"
              data-testid={`tiles-${track.key}`}
              style={{ fontFamily: 'var(--ssz-font-mono)' }}
            >
              {track.marks.map((m, i) => (
                <Tile
                  key={`${m.atMs}-${m.symbol}`}
                  mark={m}
                  onOpenSound={onOpenSound}
                  newSyllable={startsSyllable(track.marks, i)}
                />
              ))}
            </ul>
          </div>
        ),
      )}
    </div>
  );
}

/**
 * Whether the sound at `i` begins a syllable after another (F3b): tiles are grouped by syllable only
 * when every sound of the row knows its own — a clip kept before the field has none, and half a
 * grouping would mislead.
 */
export function startsSyllable(marks: readonly SoundMark[], i: number): boolean {
  if (i === 0 || marks.some((m) => m.syllable === undefined)) return false;
  return marks[i]!.syllable !== marks[i - 1]!.syllable;
}

function Tile({
  mark,
  onOpenSound,
  newSyllable,
}: {
  mark: SoundMark;
  onOpenSound?: (atomId: string) => void;
  newSyllable: boolean;
}) {
  const tone = toneOf(mark);
  const style = { ...TONE_STYLE[tone], flex: `${growOf(mark)} 1 0`, ...(newSyllable ? { marginLeft: 10 } : {}) };
  const body = (
    <>
      <span className="text-base">{mark.symbol === '' ? '·' : mark.symbol}</span>
      {mark.accuracy !== undefined && mark.accuracy !== null && (
        <span className="text-[10px] tabular-nums opacity-80">{Math.round(mark.accuracy)}</span>
      )}
    </>
  );
  const cls =
    'flex min-w-7 flex-col items-center justify-center rounded-(--ssz-radius-sm) px-1 py-1.5';
  return (
    <li
      style={style}
      className="flex"
      data-tone={tone}
      data-testid="sound-tile"
      data-syllable-start={newSyllable ? '' : undefined}
    >
      {mark.atomId !== undefined && onOpenSound !== undefined ? (
        <button
          type="button"
          onClick={() => onOpenSound(mark.atomId!)}
          className={cn(
            cls,
            'w-full cursor-pointer focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none',
          )}
        >
          {body}
        </button>
      ) : (
        <span className={cn(cls, 'w-full')}>{body}</span>
      )}
    </li>
  );
}
