import { z } from 'zod';

// Messages are keys of `Auth.Validation`; forms translate them (useValidationMessage).

export const passwordSchema = z
  .string()
  .min(8, 'passwordMinLength')
  .regex(/[A-Z]/, 'passwordUppercase')
  .regex(/[a-z]/, 'passwordLowercase')
  .regex(/[0-9]/, 'passwordDigit')
  .regex(/[^A-Za-z0-9]/, 'passwordSpecial');

export const registerSchema = z
  .object({
    email: z.string().email('emailInvalid'),
    password: passwordSchema,
    passwordConfirm: z.string(),
    acceptedTerms: z.literal(true, { message: 'termsRequired' }),
    role: z.enum(['school_admin', 'teacher', 'tutor', 'student']).optional(),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: 'passwordsMismatch',
    path: ['passwordConfirm'],
  });

export type RegisterInput = z.infer<typeof registerSchema>;
