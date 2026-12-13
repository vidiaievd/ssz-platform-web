import type { MarketingAction } from '../actions';
import { ActionButtons } from './action-buttons';

/**
 * The closing call to action across the full width (spec 20 §3.2): a headline, a line, one or two
 * buttons. Tinted with the primary colour at low strength, so it reads in both themes without a
 * gradient (brief «No gradients as decoration»).
 */
export function CtaBand({
  headline,
  subline,
  actions,
  note,
}: {
  headline: string;
  subline?: string;
  /** Already resolved for the viewer (`actionsForViewer`). */
  actions: readonly MarketingAction[];
  note?: string;
}) {
  return (
    <section
      className="px-4 py-16 md:py-20"
      style={{ background: 'oklch(var(--ssz-primary-ch) / 0.08)' }}
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-2xl font-bold tracking-tight text-balance text-(--ssz-text-primary) md:text-3xl">
          {headline}
        </h2>
        {subline ? (
          <p className="mt-3 text-base text-(--ssz-text-secondary) md:text-lg">{subline}</p>
        ) : null}
        <div className="mt-7">
          <ActionButtons actions={actions} />
          {note ? <p className="mt-3 text-sm text-(--ssz-text-muted)">{note}</p> : null}
        </div>
      </div>
    </section>
  );
}
