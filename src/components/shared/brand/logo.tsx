import { cn } from '@/lib/utils';

import {
  BUBBLE_PATH,
  DOT_PATH,
  LETTER_PATH,
  LOCKUP_VIEW_BOX,
  LOGO_COLORS,
  LOGO_NAME,
  MARK_VIEW_BOX,
  NAME_PATH,
} from './logo-shapes';

type LogoProps = {
  /** Sets the height (`h-6`); the width follows from the drawing. */
  className?: string;
};

function MarkPaths() {
  return (
    <>
      <path fill={LOGO_COLORS.bubble} d={BUBBLE_PATH} />
      <path fill={LOGO_COLORS.letter} d={LETTER_PATH} />
      <path fill={LOGO_COLORS.dot} d={DOT_PATH} />
    </>
  );
}

/** The mark alone: for a place too narrow for the name. */
export function LogoMark({ className }: LogoProps) {
  return (
    <svg
      viewBox={MARK_VIEW_BOX}
      role="img"
      aria-label={LOGO_NAME}
      className={cn('block h-6 w-auto shrink-0', className)}
    >
      <MarkPaths />
    </svg>
  );
}

/** The mark with the name. The name takes the text colour, so it follows the theme. */
export function Logo({ className }: LogoProps) {
  return (
    <svg
      viewBox={LOCKUP_VIEW_BOX}
      role="img"
      aria-label={LOGO_NAME}
      className={cn('block h-6 w-auto shrink-0 text-(--ssz-text-primary)', className)}
    >
      <MarkPaths />
      <path fill="currentColor" d={NAME_PATH} />
    </svg>
  );
}
