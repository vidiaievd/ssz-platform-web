'use client';

import { useTranslations } from 'next-intl';

/** The screen-reader name of a dialog's or sheet's close cross, in the reader's language. */
export function CloseLabel() {
  return useTranslations('Common')('close');
}
