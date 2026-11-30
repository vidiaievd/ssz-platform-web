'use client';

import { Fragment, type ReactNode } from 'react';

import { parseInlineMarkdown } from '@/features/learning/lib/parse-inline-markdown';
import { parseMarkdownBlocks, type MarkdownBlock } from '@/features/learning/lib/parse-markdown-blocks';

/**
 * A lesson text shown as the support of a task (a `multiple_choice_group` passage). The text is
 * the lesson's markdown — quotes, lists, bold speaker names — and was printed raw, `>` and `**`
 * included (plan 91, finding 1.8-10). No glossary, no prosody: the reader owns those.
 *
 * Built on the pure parsers only: this file sits behind the runner barrel, which must not pull
 * a router in.
 */
export function PassageMarkdown({ text }: { text: string }) {
  // Chunks as content-service splits a body: on blank lines; a quote's blank lines carry `>`.
  const chunks = text.split(/\n[ \t]*\n/).filter((chunk) => chunk.trim() !== '');
  return (
    <div className="flex flex-col gap-3">
      {chunks.map((chunk, i) => (
        <Fragment key={i}>{renderBlocks(parseMarkdownBlocks(chunk))}</Fragment>
      ))}
    </div>
  );
}

function renderBlocks(blocks: MarkdownBlock[]): ReactNode {
  return blocks.map((block, i) => {
    switch (block.kind) {
      case 'heading':
        return (
          <p key={i} className="m-0 font-semibold text-(--ssz-text-primary)">
            <Inline raw={block.text} />
          </p>
        );
      case 'paragraph':
        return (
          <p key={i} className="m-0">
            <Inline raw={block.text} />
          </p>
        );
      case 'list':
        return (
          <ul key={i} className="m-0 flex list-disc flex-col gap-0.5 pl-5">
            {block.items.map((item, j) => (
              <li key={j}>
                <Inline raw={item.text} />
              </li>
            ))}
          </ul>
        );
      case 'quote':
        return (
          <blockquote key={i} className="m-0 flex flex-col gap-2 border-l-2 border-(--ssz-border) pl-3">
            {renderBlocks(block.blocks)}
          </blockquote>
        );
      case 'table':
        return (
          <table key={i} className="text-[13.5px]">
            <tbody>
              {[block.head, ...block.rows].map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} className="pr-3 align-top">
                      <Inline raw={cell.text} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      default:
        // An image needs the media pipeline; a support text has none worth the weight here.
        return null;
    }
  });
}

/** `**bold**` and `*italic*` as elements; marks may nest but never partially overlap. */
function Inline({ raw }: { raw: string }) {
  const { text, marks } = parseInlineMarkdown(raw);
  return <>{renderRange(text, marks, 0, text.length)}</>;
}

type Mark = ReturnType<typeof parseInlineMarkdown>['marks'][number];

function renderRange(text: string, marks: Mark[], from: number, to: number): ReactNode[] {
  // The outermost marks inside [from, to); each renders its own inside recursively.
  const inside = marks.filter((m) => m.start >= from && m.end <= to);
  const outer = inside
    .filter((m) => !inside.some((o) => o !== m && o.start <= m.start && o.end >= m.end))
    .sort((a, b) => a.start - b.start);
  const out: ReactNode[] = [];
  let at = from;
  for (const mark of outer) {
    if (mark.start > at) out.push(text.slice(at, mark.start));
    const Tag = mark.kind === 'strong' ? 'strong' : 'em';
    out.push(<Tag key={mark.start}>{renderRange(text, marks.filter((m) => m !== mark), mark.start, mark.end)}</Tag>);
    at = mark.end;
  }
  if (at < to) out.push(text.slice(at, to));
  return out;
}
