export interface NarrationProgress {
  /** The recording has been played (or stands at a position) on this page. */
  started: boolean;
  /** Seconds. */
  position: number;
  /** Seconds; 0 while unknown. */
  duration: number;
}

/**
 * The position (in the given list) of the paragraph the narration is on, or `null` when
 * nothing is being read.
 *
 * The recording carries no timings per paragraph, so its position is spread over the
 * paragraphs by their length: a paragraph twice as long takes twice as much of the clip.
 * Close enough to follow along by, exact for nothing — it never gates anything (OQ-130 б).
 * Mirrors VoxOrd's `paragraphTones`.
 */
export function narrationParagraph(
  lengths: readonly number[],
  narration: NarrationProgress,
): number | null {
  if (!narration.started || narration.duration <= 0 || lengths.length === 0) return null;
  const total = lengths.reduce((sum, n) => sum + Math.max(1, n), 0);
  const ratio = Math.min(1, Math.max(0, narration.position / narration.duration));
  const at = ratio * total;

  let end = 0;
  for (let i = 0; i < lengths.length; i++) {
    end += Math.max(1, lengths[i]!);
    if (at < end) return i;
  }
  return lengths.length - 1;
}
