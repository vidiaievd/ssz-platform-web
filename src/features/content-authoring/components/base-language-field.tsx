'use client';

import { useTranslations } from 'next-intl';

import { Field } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { useExplanationLanguageOptions } from '../hooks/use-language-options';

interface BaseLanguageFieldProps {
  id: string;
  /** Empty string = nothing chosen yet; the select then shows the author's interface language. */
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  error?: string;
}

/**
 * «Language of explanations» (plan 100, step 4): the language the course's instructions and
 * remarks are written in. One field for the create wizard, the quick panel and course settings.
 */
export function BaseLanguageField({ id, value, onChange, disabled, error }: BaseLanguageFieldProps) {
  const t = useTranslations('Authoring');
  const { options, defaultCode } = useExplanationLanguageOptions();

  return (
    <Field
      label={t('fields.baseLanguage')}
      htmlFor={id}
      hint={t('fields.baseLanguageHint')}
      error={error}
      required
    >
      <Select value={value || defaultCode} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.code} value={option.code}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
