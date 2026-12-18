'use client';

import { BookOpen } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { useTheory, type TheoryTarget } from './theory-dialog';
import { tabOfAtom, theoryNames } from './theory';

/**
 * «Theory» (plan 91-pronunciation, Ф6 / T3): opens the pop-up on the sound's tab, or where the learner left it.
 * `named` — the label names the tab («Theory: Tonemes»), for a sound card that has one sound.
 */
export function TheoryButton({
  atomId,
  named = false,
  className,
}: Pick<TheoryTarget, 'atomId'> & { named?: boolean; className?: string }) {
  const t = useTranslations('Common.pronunciationTheory');
  const locale = useLocale();
  const theory = useTheory();
  const tab = tabOfAtom(atomId);
  const label =
    named && tab !== null ? t('openTab', { tab: theoryNames(locale).tabs[tab] }) : t('open');
  return (
    <>
      <button
        type="button"
        onClick={() => theory.open({ atomId })}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-(--ssz-border-strong) px-3 py-1 text-sm font-medium text-(--ssz-text-primary) hover:bg-(--ssz-bg-hover)',
          className,
        )}
        data-testid="theory-button"
      >
        <BookOpen aria-hidden className="size-4" />
        {label}
      </button>
      {theory.element}
    </>
  );
}
