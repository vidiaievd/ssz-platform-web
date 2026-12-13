/**
 * Three or four short facts about the product (spec 20 §3.2) — numbers from `facts.ts`, never
 * invented counts of users (spec 20 §7). A term list: the value is what the eye catches, the label
 * says what it counts.
 */
export function FactStrip({ facts }: { facts: readonly { value: string; label: string }[] }) {
  if (facts.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-8 md:flex md:justify-center md:gap-16">
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="flex flex-col-reverse items-center text-center md:max-w-48"
        >
          <dt className="mt-1 text-sm text-(--ssz-text-secondary)">{fact.label}</dt>
          <dd className="text-2xl font-bold tracking-tight text-(--ssz-text-primary) md:text-3xl">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
