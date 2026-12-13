'use client';

import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

type ChoiceCardProps = {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: string;
  disabled?: boolean;
  /** `radio` inside a radiogroup, `checkbox` for a multiple choice. */
  role?: 'radio' | 'checkbox';
  /** A short mark beside the title («main»). */
  badge?: string;
};

/** One answer of a questionnaire screen: a full-width card the whole of which is clickable. */
export function ChoiceCard({ selected, onSelect, title, description, disabled, role = 'radio', badge }: ChoiceCardProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex w-full items-start gap-3 rounded-(--ssz-radius-md) border px-4 py-3 text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected
          ? 'border-(--ssz-color-primary-600) bg-(--ssz-color-primary-600)/8'
          : 'border-(--ssz-border-base) hover:bg-(--ssz-bg-subtle)',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center border',
          role === 'radio' ? 'rounded-full' : 'rounded-sm',
          selected ? 'border-(--ssz-color-primary-600) bg-(--ssz-color-primary-600) text-white' : 'border-(--ssz-border-strong)',
        )}
      >
        {selected && <Check className="size-3.5" />}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 font-medium text-(--ssz-text-primary)">
          {title}
          {badge && (
            <span className="rounded-full bg-(--ssz-color-primary-600) px-2 py-0.5 text-xs font-medium text-white">{badge}</span>
          )}
        </span>
        {description && <span className="mt-0.5 block text-sm text-(--ssz-text-secondary)">{description}</span>}
      </span>
    </button>
  );
}

type ChipProps = {
  selected: boolean;
  onToggle: () => void;
  label: string;
  disabled?: boolean;
  role?: 'radio' | 'checkbox';
  /** A chosen chip of the second rank (an extra interest): outlined instead of filled. */
  secondary?: boolean;
};

/** A short answer among many (interests, minutes a day). */
export function Chip({ selected, onToggle, label, disabled, role = 'checkbox', secondary }: ChipProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled && !selected}
      onClick={onToggle}
      className={cn(
        'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected && !secondary && 'border-(--ssz-color-primary-600) bg-(--ssz-color-primary-600) text-white',
        selected && secondary && 'border-(--ssz-color-primary-600) bg-(--ssz-color-primary-600)/8 text-(--ssz-color-primary-600)',
        !selected && 'border-(--ssz-border-base) text-(--ssz-text-secondary) hover:bg-(--ssz-bg-subtle)',
        disabled && !selected && 'cursor-not-allowed opacity-50',
      )}
    >
      {label}
    </button>
  );
}
