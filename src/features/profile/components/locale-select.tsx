'use client';

import { useController, type Control } from 'react-hook-form';
import { useTranslations } from 'next-intl';

import { ignoreEmptyChoice } from '../lib/select-choice';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LOCALE_LABELS, LOCALES } from '@/lib/i18n/config';
import type { UpdateProfileInput } from '../schemas';

type LocaleSelectProps = {
  name: keyof Pick<UpdateProfileInput, 'uiLocale'>;
  control: Control<UpdateProfileInput>;
  disabled?: boolean;
};

export function LocaleSelect({ name, control, disabled }: LocaleSelectProps) {
  const { field } = useController({ name, control });
  const t = useTranslations('Profile.selects');

  return (
    <Select value={field.value} onValueChange={ignoreEmptyChoice(field.onChange)} disabled={disabled}>
      <SelectTrigger className="w-full" aria-label={t('localeLabel')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LOCALES.map((locale) => (
          <SelectItem key={locale} value={locale}>
            {LOCALE_LABELS[locale]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
