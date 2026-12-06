'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { normalise, type SoundMark } from './waves';

/*
 * Two waves on one time grid (platform plan 95, П-8 items 4–5, Q5; web step 12) — the phone's
 * `DualWave` in SVG.
 *
 * The reference above, the learner's try below, both from 0 on the same scale — `scaleMs` is
 * the width, so a longer sound is a longer wave (*takk* against *tak*). Sounds are marked on
 * their starts with the NB Uttale symbol; a weak sound of the try is banded. A click on a wave
 * plays it, and while it plays a cursor runs along it (`position`, ms into the wave). The SVG is
 * drawn in a fixed 1000-unit box stretched to the width, so nothing has to be measured. With
 * `onPlaySound` a sound's symbol is a button of its own, under its wave (the pronunciation session,
 * platform plan 91, П-24: that sound, in both waves).
 */

export interface WaveTrack {
  key: string;
  label: string;
  /** Loudness, evenly spread over `lengthMs`. */
  peaks: number[];
  lengthMs: number;
  marks: SoundMark[];
}

export interface DualWaveProps {
  reference: WaveTrack | null;
  attempt: WaveTrack | null;
  scaleMs: number;
  /** The wave sounding now, by its key. */
  playing: string | null;
  position: number;
  onPlay: (key: string) => void;
  /** A wave cannot be played now (recording, checking). */
  disabled?: boolean;
  /** A click on a sound's symbol; without it the symbols are only labels. */
  onPlaySound?: (trackKey: string, mark: SoundMark) => void;
}

const BOX_W = 1000;
const BOX_H = 56;
const GRID_MS = 100;

export function DualWave({
  reference,
  attempt,
  scaleMs,
  playing,
  position,
  onPlay,
  disabled = false,
  onPlaySound,
}: DualWaveProps) {
  const t = useTranslations('ExerciseRunner.readAloud.trainer');
  return (
    <div className="flex flex-col gap-2.5" data-testid="dual-wave">
      {[reference, attempt].map((track, row) =>
        track === null ? null : (
          <WaveRow
            key={track.key}
            track={track}
            scaleMs={scaleMs}
            playing={playing === track.key}
            position={position}
            onPlay={() => onPlay(track.key)}
            onPlaySound={
              onPlaySound === undefined ? undefined : (mark) => onPlaySound(track.key, mark)
            }
            disabled={disabled}
            tint={row === 0 ? 'var(--ssz-color-primary-500)' : 'var(--ssz-text-primary)'}
          />
        ),
      )}
      <span className="self-end text-[11px] text-(--ssz-text-muted) tabular-nums">
        {t('scale', { seconds: (scaleMs / 1000).toFixed(1) })}
      </span>
    </div>
  );
}

function WaveRow({
  track,
  scaleMs,
  playing,
  position,
  onPlay,
  onPlaySound,
  disabled,
  tint,
}: {
  track: WaveTrack;
  scaleMs: number;
  playing: boolean;
  position: number;
  onPlay: () => void;
  onPlaySound?: (mark: SoundMark) => void;
  disabled: boolean;
  tint: string;
}) {
  const x = (ms: number) => (ms / scaleMs) * BOX_W;
  const pct = (ms: number) => `${Math.min(100, Math.max(0, (ms / scaleMs) * 100))}%`;
  const drawn = Math.max(1, Math.min(BOX_W, x(track.lengthMs)));
  const peaks = normalise(track.peaks);
  const bar = peaks.length > 0 ? drawn / peaks.length : 0;
  const mid = BOX_H / 2;
  const grid: number[] = [];
  for (let ms = GRID_MS; ms < scaleMs; ms += GRID_MS) grid.push(x(ms));

  const symbols = track.marks.some((m) => m.symbol !== '') && (
    <span className="relative block h-[18px] w-full" style={{ fontFamily: 'var(--ssz-font-mono)' }}>
      {track.marks.map((m) =>
        m.symbol === '' ? null : (
          <span
            key={`sym-${m.atMs}`}
            className={cn(
              'absolute top-0 pl-0.5 text-[13px]',
              m.weak
                ? 'font-bold text-(--ssz-color-warning-700) underline'
                : 'text-(--ssz-text-secondary)',
            )}
            style={{ left: `min(${pct(m.atMs)}, calc(100% - 14px))` }}
          >
            {m.symbol}
          </span>
        ),
      )}
    </span>
  );

  const soundButtons = (
    <span className="relative block h-[22px] w-full" style={{ fontFamily: 'var(--ssz-font-mono)' }}>
      {track.marks.map((m) =>
        m.symbol === '' ? null : (
          <button
            type="button"
            key={`sym-${m.atMs}`}
            aria-label={m.symbol}
            disabled={disabled}
            onClick={() => onPlaySound?.(m)}
            data-testid={`sound-${track.key}-${m.atMs}`}
            className={cn(
              'absolute top-0 rounded-(--ssz-radius-sm) px-0.5 text-[13px] hover:bg-(--ssz-surface-muted) disabled:opacity-60',
              'focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none',
              m.weak
                ? 'font-bold text-(--ssz-color-warning-700) underline'
                : 'text-(--ssz-text-secondary)',
            )}
            style={{ left: `min(${pct(m.atMs)}, calc(100% - 14px))` }}
          >
            {m.symbol}
          </button>
        ),
      )}
    </span>
  );

  const wave = (
    <button
      type="button"
      aria-label={track.label}
      aria-pressed={playing}
      disabled={disabled}
      onClick={onPlay}
      data-testid={`wave-${track.key}`}
      className={cn(
        'flex w-full flex-col gap-1 rounded-(--ssz-radius-sm) text-left disabled:cursor-not-allowed disabled:opacity-60',
        'focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none',
      )}
    >
      <span className="text-xs text-(--ssz-text-muted)">{track.label}</span>
      <span className="relative block h-14 w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${BOX_W} ${BOX_H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {grid.map((gx) => (
            <line
              key={gx}
              x1={gx}
              x2={gx}
              y1={0}
              y2={BOX_H}
              stroke="var(--ssz-border-default)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {track.marks
            .filter((m) => m.weak)
            .map((m) => (
              <rect
                key={`band-${m.atMs}`}
                x={Math.max(0, x(m.atMs))}
                y={0}
                width={Math.max(3, x(m.durationMs))}
                height={BOX_H}
                fill="var(--ssz-color-warning-100)"
              />
            ))}
          {peaks.map((p, i) => {
            const h = Math.max(1.5, p * (BOX_H - 6));
            return (
              <rect
                key={i}
                x={i * bar}
                y={mid - h / 2}
                width={Math.max(1, bar * 0.7)}
                height={h}
                fill={tint}
                opacity={0.85}
              />
            );
          })}
          {track.marks.map((m) => (
            <line
              key={`mark-${m.atMs}`}
              x1={x(m.atMs)}
              x2={x(m.atMs)}
              y1={0}
              y2={BOX_H}
              stroke={m.weak ? 'var(--ssz-color-warning-700)' : 'var(--ssz-text-muted)'}
              strokeWidth={m.weak ? 1.5 : 1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {playing && (
          <span
            aria-hidden="true"
            data-testid={`cursor-${track.key}`}
            className="absolute top-0 h-full w-0.5"
            style={{ left: pct(position), background: 'var(--ssz-color-primary-700)' }}
          />
        )}
      </span>
      {onPlaySound === undefined && symbols}
    </button>
  );
  if (onPlaySound === undefined) return wave;
  return (
    <div className="flex flex-col gap-1">
      {wave}
      {soundButtons}
    </div>
  );
}
