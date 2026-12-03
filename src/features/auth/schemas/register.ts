import { z } from 'zod';

// Messages are keys of `Auth.Validation`; forms translate them (useValidationMessage).

export const passwordSchema = z
  .string()
  .min(12, 'passwordMinLength')
  .max(128, 'passwordMaxLength')
  .regex(/[A-Z]/, 'passwordUppercase')
  .regex(/[a-z]/, 'passwordLowercase')
  .regex(/[0-9]/, 'passwordDigit')
  .regex(/[^A-Za-z0-9]/, 'passwordSpecial');

/**
 * The roles a person may give themselves (plan 97, Р7): `teacher` comes only from accepting a
 * school's invitation, never from the form — auth answers it 422 `ROLE_NOT_SELF_ASSIGNABLE`.
 */
export const SELF_REGISTER_ROLES = ['student', 'tutor', 'school_admin'] as const;
export type SelfRegisterRole = (typeof SELF_REGISTER_ROLES)[number];

/**
 * One form for every role (plan 97, §3): the password once (with "show"), the terms and privacy
 * policy, and "I am 18 or older". Name and languages are asked in onboarding, not here.
 */
export const registerSchema = z.object({
  email: z.string().email('emailInvalid'),
  password: passwordSchema,
  acceptedTerms: z.literal(true, { message: 'termsRequired' }),
  ageConfirmed: z.literal(true, { message: 'ageRequired' }),
  role: z.enum(SELF_REGISTER_ROLES).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
