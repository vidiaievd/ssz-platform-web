/**
 * A first-wave page before its blocks are built (spec 20 §9, step 2): the page's headline and
 * subline from the messaging canon, nothing else. Each page replaces it with `PageHero` and its
 * blocks in its own step.
 */
export function MarketingPageStub({ headline, subline }: { headline: string; subline: string }) {
  return (
    <section className="px-4 pb-20 pt-16 md:pt-24">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-(--ssz-text-primary) md:text-5xl">
          {headline}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-(--ssz-text-secondary)">{subline}</p>
      </div>
    </section>
  );
}
