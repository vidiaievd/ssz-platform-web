'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { PRONUNCIATION_THEORY_TABS } from './version';
import {
  readLastTab,
  rememberTab,
  tabOfAtom,
  tabOfHash,
  theoryNames,
  theoryUrl,
  type TheoryTab,
} from './theory';

/*
 * The theory pop-up (plan 91-pronunciation, Ф6 / T3): the built page in an iframe, opened on the tab asked for;
 * closing it leaves the learner where they were — in the lesson, the exercise, the session step.
 */

export interface TheoryTarget {
  /** A sound atom (`nb:kj`): the theory opens on the tab that explains it. */
  atomId?: string;
  /** An explicit tab; wins over the atom's. */
  tab?: TheoryTab;
  /** Offer the atom's sound card beside the theory (a sound tile opened it, not the card itself). */
  withCard?: boolean;
}

/** Asked tab, else the atom's, else where the learner left the theory last, else the first. */
export function startTab(target: TheoryTarget): TheoryTab {
  return target.tab ?? tabOfAtom(target.atomId) ?? readLastTab() ?? PRONUNCIATION_THEORY_TABS[0];
}

export function TheoryDialog({
  target,
  onClose,
}: {
  target: TheoryTarget | null;
  onClose: () => void;
}) {
  const t = useTranslations('Common.pronunciationTheory');
  const locale = useLocale();
  const { resolvedTheme } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const names = theoryNames(locale);

  const close = () => {
    // The page is ours (same origin): the tab it shows now is where «Theory» reopens next time.
    try {
      const shown = tabOfHash(frame.current?.contentWindow?.location.hash ?? '');
      if (shown !== null) rememberTab(shown);
    } catch {
      // A page that is not ours (never, but an iframe may say so): nothing to remember.
    }
    onClose();
  };

  const card = target?.withCard && target.atomId !== undefined ? target.atomId : null;

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
      {target !== null && (
        <DialogContent
          aria-describedby={undefined}
          data-testid="theory-dialog"
          className="flex h-[calc(100dvh-1rem)] w-full max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:h-[min(56rem,calc(100dvh-2rem))] sm:max-w-280"
        >
          <div className="flex min-h-12 items-center gap-3 border-b border-(--ssz-border-default) py-2 pr-12 pl-4">
            <DialogTitle className="text-base font-semibold text-(--ssz-text-primary)">
              {names.title}
            </DialogTitle>
            {card !== null && (
              // A plain link to a new tab (the step stays): the locale is spelled out, as `WordView` did before.
              <a
                href={`/${locale}/student/pronunciation/sound/${encodeURIComponent(card)}`}
                target="_blank"
                rel="noopener"
                className="ml-auto text-sm text-(--ssz-text-accent) underline underline-offset-2"
                data-testid="theory-card-link"
              >
                {t('card')} ↗
              </a>
            )}
          </div>
          <iframe
            ref={frame}
            title={names.title}
            src={theoryUrl({ locale, theme: resolvedTheme, tab: startTab(target) })}
            className="w-full flex-1 border-0"
            data-testid="theory-frame"
            // Once the learner clicks inside the page, keys go to its document, not to the dialog: Escape is
            // passed back so it still closes the pop-up (found live, Ф6 session 3).
            onLoad={() => {
              try {
                frame.current?.contentWindow?.addEventListener('keydown', (e) => {
                  if (e.key === 'Escape') close();
                });
              } catch {
                // Not our page: the close button and a click outside still work.
              }
            }}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

/** A pop-up owned by the component that opens it: `open(target)`, and `element` placed anywhere in its tree. */
export function useTheory(): { open: (target?: TheoryTarget) => void; element: ReactNode } {
  const [target, setTarget] = useState<TheoryTarget | null>(null);
  const open = useCallback((next: TheoryTarget = {}) => setTarget(next), []);
  const element = <TheoryDialog target={target} onClose={() => setTarget(null)} />;
  return { open, element };
}
