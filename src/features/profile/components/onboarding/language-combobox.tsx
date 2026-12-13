'use client';

import { useState, useMemo } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { buildLanguageOptions, languageSearchValue } from '../../lib/iso-languages';

type LanguageComboboxProps = {
  value: string;
  onChange: (code: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  exclude?: string[];
  disabled?: boolean;
  id?: string;
};

export function LanguageCombobox({
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  exclude = [],
  disabled,
  id,
}: LanguageComboboxProps) {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const t = useTranslations('Common.languagePicker');

  const options = useMemo(() => buildLanguageOptions(exclude, locale), [exclude, locale]);
  const selected = options.find((l) => l.code === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          {selected ? (
            <span className="flex items-baseline gap-2 truncate">
              <span>{selected.endonym}</span>
              {selected.endonym !== selected.localized && (
                <span className="text-xs text-(--ssz-text-muted) truncate">{selected.localized}</span>
              )}
            </span>
          ) : (
            <span className="text-(--ssz-text-muted)">{placeholder}</span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder={searchPlaceholder ?? t('search')} />
          <CommandList>
            <CommandEmpty>{emptyText ?? t('empty')}</CommandEmpty>
            <CommandGroup>
              {options.map((lang) => (
                <CommandItem
                  key={lang.code}
                  value={languageSearchValue(lang)}
                  onSelect={() => {
                    onChange(lang.code);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn('mr-2 h-4 w-4 shrink-0', value === lang.code ? 'opacity-100' : 'opacity-0')}
                  />
                  <span className="font-medium">{lang.endonym}</span>
                  {lang.endonym !== lang.localized && (
                    <span className="ml-2 text-xs text-(--ssz-text-muted) truncate">{lang.localized}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
