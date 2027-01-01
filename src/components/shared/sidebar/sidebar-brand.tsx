import { Link } from '@/lib/i18n/navigation';
import { Logo, LogoMark } from '@/components/shared/brand/logo';
import { cn } from '@/lib/utils';
import type { NavSection } from './types';

type SidebarBrandProps = {
  sections: NavSection[];
  collapsed?: boolean;
};

/** The platform's logo at the head of the menu; leads to the menu's first screen. */
export function SidebarBrand({ sections, collapsed = false }: SidebarBrandProps) {
  const home = sections[0]?.items[0]?.href;
  const logo = collapsed ? <LogoMark className="h-7" /> : <Logo />;

  return (
    // As high as the top bar, so that the two bottom borders make one line.
    <div
      className={cn(
        'flex h-14 shrink-0 items-center border-b border-border',
        collapsed ? 'justify-center' : 'px-4',
      )}
    >
      {home ? (
        <Link
          href={home}
          className="rounded-sm focus-visible:outline-none focus-visible:shadow-focus-primary"
        >
          {logo}
        </Link>
      ) : (
        logo
      )}
    </div>
  );
}
