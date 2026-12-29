import {
  composeSourceMaps,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  type InlineMarkKind,
} from '@/features/learning';
import type { LessonReaderWord } from '@/features/content/types';

/**
 * A line of a dialogue lesson (platform plan 107): who speaks, and the words cut where their
 * emphasis and the lesson's words begin and end.
 */

/** `**Sara:** Hei` — the same rule as the phone's reader and the narration script. */
const TURN = /^\*\*([^*]+?)(?::\*\*|\*\*:)\s*(.*)$/;
const STAGE_DIRECTION = /^(.*?)\s*\([^)]*\)\s*$/;
const MARKUP = /[*_]/g;

export interface LineSegment {
  text: string;
  /** Offset in the line's displayed text. */
  start: number;
  marks: InlineMarkKind[];
  /** The lesson word the stretch belongs to. */
  itemId: string | null;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  segments: LineSegment[];
}

/**
 * The paragraph as a spoken line, or null when it is something else — an instruction, a remark.
 * A lesson word that cannot be placed exactly is left unmarked: a missing underline, never a
 * misplaced one.
 */
export function parseDialogueLine(
  markdown: string,
  words: readonly LessonReaderWord[],
): DialogueLine | null {
  const blocks = parseMarkdownBlocks(markdown);
  const [block] = blocks;
  if (blocks.length !== 1 || block?.kind !== 'paragraph') return null;

  const turn = TURN.exec(block.text);
  if (!turn) return null;
  const label = turn[1]!.trim();
  const speaker = (STAGE_DIRECTION.exec(label)?.[1] ?? label).trim();
  const rest = turn[2]!;
  if (!speaker || /[.!?…:;«»"()]/.test(speaker) || speaker.split(/\s+/).length > 4) return null;
  if (rest === '') return null;

  const inline = parseInlineMarkdown(rest);
  const restStart = block.text.length - rest.length;
  const source = composeSourceMaps(block.sourceIndexOf.slice(restStart), inline.sourceIndexOf);

  const owner: (string | null)[] = new Array<string | null>(inline.text.length).fill(null);
  for (const word of words) {
    const from = source.findIndex((at) => at >= word.start && at < word.end);
    if (from === -1) continue;
    let to = from;
    while (to < inline.text.length && source[to]! < word.end) to += 1;
    const written = markdown.slice(word.start, word.end).replace(MARKUP, '');
    if (inline.text.slice(from, to) !== written) continue;
    owner.fill(word.vocabularyItemId, from, to);
  }

  const marksAt = (k: number) =>
    inline.marks.filter((mark) => mark.start <= k && k < mark.end).map((mark) => mark.kind);

  const segments: LineSegment[] = [];
  let at = 0;
  while (at < inline.text.length) {
    const marks = marksAt(at);
    let to = at + 1;
    while (to < inline.text.length && owner[to] === owner[at] && marksAt(to).join() === marks.join()) {
      to += 1;
    }
    segments.push({ text: inline.text.slice(at, to), start: at, marks, itemId: owner[at]! });
    at = to;
  }
  return { speaker, text: inline.text, segments };
}
