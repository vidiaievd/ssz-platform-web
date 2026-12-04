'use client';

import { useRef } from 'react';

import { cn } from '@/lib/utils';

const LENGTH = 6;

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Called once all six digits are in — typed or pasted. */
  onComplete?: (value: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  /** Accessible name of the group; each cell is "<label> <n>". */
  label: string;
};

/**
 * Six cells for the code from the letter (plan 97, §3). Typing moves forward, Backspace back,
 * a pasted code fills every cell at once; the first cell offers `one-time-code`, so a browser or
 * phone that reads the letter can fill it in.
 */
export function VerificationCodeInput({ value, onChange, onComplete, disabled, hasError, label }: Props) {
  const cells = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? '');

  function focus(index: number) {
    cells.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus();
  }

  function commit(next: string) {
    const clean = next.replace(/\D/g, '').slice(0, LENGTH);
    onChange(clean);
    if (clean.length === LENGTH) onComplete?.(clean);
  }

  function handleInput(index: number, raw: string) {
    const typed = raw.replace(/\D/g, '');
    if (!typed) return;
    // More than one digit at once: a paste or the browser's autofill — spread it from this cell.
    const next = (value.slice(0, index) + typed).slice(0, LENGTH);
    commit(next);
    focus(next.length);
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[index]) {
        commit(value.slice(0, index) + value.slice(index + 1));
      } else if (index > 0) {
        commit(value.slice(0, index - 1) + value.slice(index));
        focus(index - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(index - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(index + 1);
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    commit(pasted);
    focus(Math.min(pasted.length, LENGTH - 1));
  }

  return (
    <div role="group" aria-label={label} className="flex justify-center gap-2">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            cells.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          pattern="[0-9]*"
          maxLength={i === 0 ? LENGTH : 1}
          aria-label={`${label} ${i + 1}`}
          value={digit}
          disabled={disabled}
          onChange={(e) => handleInput(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={cn(
            'size-11 rounded-md border-[1.5px] bg-(--ssz-bg-surface) text-center text-lg font-semibold tabular-nums',
            'text-(--ssz-text-primary) focus-visible:outline-none focus-visible:border-primary focus-visible:shadow-focus-primary',
            'disabled:cursor-not-allowed disabled:opacity-60',
            hasError ? 'border-error' : 'border-border',
          )}
        />
      ))}
    </div>
  );
}
