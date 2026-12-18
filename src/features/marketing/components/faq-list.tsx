import { ChevronDown } from 'lucide-react';

/** FAQPage structured data for search (spec 20 §6 «Поиск»). `<` is escaped so an answer cannot close the script. */
export function faqJsonLd(items: readonly { question: string; answer: string }[]): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }).replace(/</g, '\\u003c');
}

/**
 * Questions with answers that open in place (spec 20 §3.2). Native `<details>`: opens from the
 * keyboard, needs no client script, and the answers stay in the page for search. With `jsonLd` the
 * list also gives its FAQPage markup — leave it on for one list per page only.
 */
export function FaqList({
  items,
  jsonLd = true,
}: {
  items: readonly { question: string; answer: string }[];
  jsonLd?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div className="mx-auto max-w-3xl">
      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {items.map((item) => (
          <li key={item.question}>
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left font-semibold text-(--ssz-text-primary) focus-visible:outline-none focus-visible:shadow-focus-primary [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDown
                  aria-hidden
                  className="size-5 shrink-0 text-(--ssz-text-muted) transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-(--ssz-text-secondary)">
                {item.answer}
              </p>
            </details>
          </li>
        ))}
      </ul>
      {jsonLd ? (
        <script
          type="application/ld+json"
          // Built from our own strings; `faqJsonLd` escapes `<`.
          dangerouslySetInnerHTML={{ __html: faqJsonLd(items) }}
        />
      ) : null}
    </div>
  );
}
