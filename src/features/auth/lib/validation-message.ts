import { useTranslations } from 'next-intl';

/**
 * Keys the auth form schemas carry as their zod messages. The schemas stay free of
 * translations; the forms turn a key into the learner's language when they show it.
 */
export const VALIDATION_KEYS = [
  'emailInvalid',
  'passwordMinLength',
  'passwordMaxLength',
  'passwordUppercase',
  'passwordLowercase',
  'passwordDigit',
  'passwordSpecial',
  'passwordsMismatch',
  'termsRequired',
  'ageRequired',
] as const;

export type ValidationKey = (typeof VALIDATION_KEYS)[number];

function isValidationKey(message: string): message is ValidationKey {
  return (VALIDATION_KEYS as readonly string[]).includes(message);
}

/** A field error in the reader's language; a message that is not a key (a server's) is shown as it came. */
export function useValidationMessage() {
  const t = useTranslations('Auth.Validation');
  return (message: string | undefined): string | undefined => {
    if (message === undefined) return undefined;
    return isValidationKey(message) ? t(message) : message;
  };
}
