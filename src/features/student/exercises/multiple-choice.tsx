'use client';

/**
 * @deprecated OLD exercise-solving system — superseded by the `runner/`
 * exercises (placement, unit-flow practice) and the realigned authoring
 * exercise contract. No live consumers; slated for full removal.
 */

import { useEffect, useRef, useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import type { ExerciseDisplay } from '@/features/content/types';
import { primaryInstructionText } from '@/features/content/lib/instruction-text';
import { submitAttemptAction } from '../actions/submit-attempt';
import type { AttemptResult } from '../types/exercise';
import { FeedbackPanel } from './feedback-panel';
import { useErrorMessage } from '@/lib/errors/use-error-message';

interface MultipleChoiceExerciseProps {
  exercise: ExerciseDisplay;
  /** Called once after the attempt is scored — used by flows that drive their own "next" step. */
  onAnswered?: (result: AttemptResult) => void;
}

export function MultipleChoiceExercise({ exercise, onAnswered }: MultipleChoiceExerciseProps) {
  const t = useTranslations('Exercise');
  const locale = useLocale();
  const tErrors = useErrorMessage();
  const content = exercise.content;

  const question = typeof content.question === 'string' ? content.question : '';
  const options = Array.isArray(content.options)
    ? (content.options as Array<{ id: string; text: string }>)
    : [];

  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const startedAtRef = useRef(0);
  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  function handleSubmit() {
    if (selected === null) return;
    startTransition(async () => {
      const res = await submitAttemptAction({
        exerciseId: exercise.id,
        type: 'multiple_choice',
        answer: { correct_option_ids: [selected] },
        timeSpentSeconds: (Date.now() - startedAtRef.current) / 1000,
      });
      if (!res.ok) {
        toast.error(tErrors(res.error));
        return;
      }
      setResult(res.value);
      onAnswered?.(res.value);
    });
  }

  function handleRetry() {
    setSelected(null);
    setResult(null);
    startedAtRef.current = Date.now();
  }

  const isSubmitted = result !== null;

  function optionStyle(optionId: string) {
    const base =
      'w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
    if (!isSubmitted) {
      return selected === optionId
        ? `${base} border-primary bg-primary/10 font-medium`
        : `${base} border-border bg-card hover:bg-muted`;
    }
    if (optionId === selected && result?.verdict === 'correct')
      return `${base} border-green-500 bg-green-50 dark:bg-green-950/30 font-medium`;
    if (optionId === selected && result?.verdict !== 'correct')
      return `${base} border-red-500 bg-red-50 dark:bg-red-950/30`;
    return `${base} border-border bg-card opacity-60`;
  }

  return (
    <div className="space-y-4">
      {primaryInstructionText(exercise.instructions, { learnerLanguage: locale, sourceLanguage: exercise.sourceLanguage }) && (
        <p className="text-muted-foreground text-sm">
          {primaryInstructionText(exercise.instructions, { learnerLanguage: locale, sourceLanguage: exercise.sourceLanguage })}
        </p>
      )}

      <p className="text-base font-medium">{question}</p>

      <div className="space-y-2" role="radiogroup" aria-label={t('mc.optionsLabel')}>
        {options.map((option, i) => (
          <button
            key={option.id}
            role="radio"
            aria-checked={selected === option.id}
            className={optionStyle(option.id)}
            onClick={() => !isSubmitted && setSelected(option.id)}
            disabled={isSubmitted || isPending}
          >
            <span className="mr-3 font-mono text-muted-foreground">
              {String.fromCharCode(65 + i)}.
            </span>
            {option.text}
          </button>
        ))}
      </div>

      {!isSubmitted && (
        <Button
          variant="primary"
          size="sm"
          onClick={handleSubmit}
          loading={isPending}
          disabled={selected === null || isPending}
        >
          {t('submit')}
        </Button>
      )}

      {result && <FeedbackPanel result={result} onRetry={handleRetry} />}
    </div>
  );
}
