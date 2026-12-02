import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/lib/i18n/config';

/*
 * The profile is born at registration with the service's defaults (`en`, `UTC`), before the person
 * has said anything. Onboarding is the first setup, so it offers what the person is using now:
 * the language of the page they read and their browser's time zone.
 */

export function onboardingLocale(pageLocale: string): Locale {
  return (LOCALES as readonly string[]).includes(pageLocale) ? (pageLocale as Locale) : DEFAULT_LOCALE;
}

/** A saved zone other than the default stays; `UTC` (or nothing) gives way to the browser's zone. */
export function onboardingTimezone(saved: string | null | undefined, browser: string | null | undefined): string {
  if (saved && saved !== 'UTC') return saved;
  return browser || saved || 'UTC';
}
