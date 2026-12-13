import { Button } from '@/components/ui/button';
import { Link } from '@/lib/i18n/navigation';
import { cn } from '@/lib/utils';

import type { MarketingAction } from '../actions';

/**
 * The buttons of a hero or a band: the first is the main one, the second is quieter (outline).
 * Takes the actions already resolved for the viewer (`actionsForViewer`); more than two is a page's
 * mistake, so the rest are not drawn.
 */
export function ActionButtons({
  actions,
  align = 'center',
}: {
  actions: readonly MarketingAction[];
  align?: 'center' | 'start';
}) {
  if (actions.length === 0) return null;
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row',
        align === 'center' ? 'items-stretch sm:justify-center' : 'items-stretch sm:items-center',
      )}
    >
      {actions.slice(0, 2).map((action, index) => (
        <Button
          key={action.href + action.label}
          variant={index === 0 ? 'primary' : 'outline'}
          size="lg"
          // The quieter button keeps the surface under it, so its text holds AA contrast on a tinted band too.
          className={index === 0 ? undefined : 'bg-surface'}
          asChild
        >
          <Link href={action.href}>{action.label}</Link>
        </Button>
      ))}
    </div>
  );
}
