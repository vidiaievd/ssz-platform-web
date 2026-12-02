import { z } from 'zod';
import { passwordSchema } from '@/features/auth/schemas';

export const studentRegisterSchema = z
  .object({
    email: z.string().email('emailInvalid'),
    password: passwordSchema,
    passwordConfirm: z.string(),
    dateOfBirth: z.string().optional(),
    acceptedTerms: z.literal(true, { message: 'termsRequired' }),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    message: 'passwordsMismatch',
    path: ['passwordConfirm'],
  });

export type StudentRegisterInput = z.infer<typeof studentRegisterSchema>;
