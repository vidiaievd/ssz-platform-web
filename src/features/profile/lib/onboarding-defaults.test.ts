import { describe, expect, it } from 'vitest';

import { onboardingLocale, onboardingTimezone } from './onboarding-defaults';

// Plan 91, finding 1.8-5: onboarding on /ru offered English and UTC — the profile's birth defaults.
describe('onboardingLocale', () => {
  it('offers the language of the page', () => {
    expect(onboardingLocale('ru')).toBe('ru');
    expect(onboardingLocale('nb')).toBe('nb');
  });

  it('falls back to English for a locale the web does not have', () => {
    expect(onboardingLocale('de')).toBe('en');
  });
});

describe('onboardingTimezone', () => {
  it('lets the browser replace the UTC default', () => {
    expect(onboardingTimezone('UTC', 'Europe/Oslo')).toBe('Europe/Oslo');
    expect(onboardingTimezone(undefined, 'Europe/Kyiv')).toBe('Europe/Kyiv');
  });

  it('keeps a zone the person saved', () => {
    expect(onboardingTimezone('Europe/Berlin', 'Europe/Oslo')).toBe('Europe/Berlin');
  });

  it('stays on UTC when the browser says nothing', () => {
    expect(onboardingTimezone('UTC', undefined)).toBe('UTC');
    expect(onboardingTimezone(null, '')).toBe('UTC');
  });
});
