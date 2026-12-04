import { describe, expect, it } from 'vitest';

import {
  forgotPasswordSchema,
  loginSchema,
  mfaChallengeSchema,
  registerSchema,
  resetPasswordSchema,
} from './index';

describe('loginSchema', () => {
  it('accepts valid credentials', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: 'pass' }).success).toBe(
      true,
    );
  });

  it('rejects an invalid email', () => {
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'pass' }).success).toBe(false);
  });

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: '' }).success).toBe(false);
  });
});

describe('mfaChallengeSchema', () => {
  const base = { mfaChallengeToken: 'token' };

  it('accepts a valid 6-digit code', () => {
    expect(mfaChallengeSchema.safeParse({ ...base, code: '123456' }).success).toBe(true);
  });

  it('rejects a 5-digit code', () => {
    expect(mfaChallengeSchema.safeParse({ ...base, code: '12345' }).success).toBe(false);
  });

  it('rejects a 7-digit code', () => {
    expect(mfaChallengeSchema.safeParse({ ...base, code: '1234567' }).success).toBe(false);
  });

  it('rejects non-digit characters', () => {
    expect(mfaChallengeSchema.safeParse({ ...base, code: 'abcdef' }).success).toBe(false);
  });
});

describe('registerSchema', () => {
  const valid = {
    email: 'user@example.com',
    password: 'ValidPass12!',
    acceptedTerms: true as const,
    ageConfirmed: true as const,
  };

  it('accepts valid registration data', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it('accepts the self-assignable roles', () => {
    for (const role of ['student', 'tutor', 'school_admin']) {
      expect(registerSchema.safeParse({ ...valid, role }).success).toBe(true);
    }
  });

  // Plan 97, Р7: `teacher` comes only from accepting a school's invitation.
  it('refuses teacher as a self-chosen role', () => {
    expect(registerSchema.safeParse({ ...valid, role: 'teacher' }).success).toBe(false);
  });

  // auth's rule (RegisterUserCommandValidator, PasswordRules): 12–128 characters. The form let 8 through.
  it.each(['Ab1!', 'Short1!pass', 'nouppercase1!', 'NoDigitsHere!', 'NoSpecial1A', `Aa1!${'x'.repeat(125)}`])('rejects a weak password %s', (password) => {
    expect(registerSchema.safeParse({ ...valid, password }).success).toBe(false);
  });

  it('rejects unaccepted terms', () => {
    expect(registerSchema.safeParse({ ...valid, acceptedTerms: false }).success).toBe(false);
  });

  it('rejects a registration without the age confirmation', () => {
    const result = registerSchema.safeParse({ ...valid, ageConfirmed: false });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('ageRequired');
  });
});

describe('forgotPasswordSchema', () => {
  it('accepts a valid email', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'user@example.com' }).success).toBe(true);
  });

  it('rejects an invalid email', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  const valid = { token: 'reset-token', password: 'NewPassword1!', passwordConfirm: 'NewPassword1!' };

  it('accepts valid reset data', () => {
    expect(resetPasswordSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects mismatched passwords', () => {
    expect(resetPasswordSchema.safeParse({ ...valid, passwordConfirm: 'wrong' }).success).toBe(
      false,
    );
  });

  it('rejects a weak password', () => {
    expect(
      resetPasswordSchema.safeParse({ ...valid, password: 'weak', passwordConfirm: 'weak' })
        .success,
    ).toBe(false);
  });

  it('rejects a missing token', () => {
    expect(resetPasswordSchema.safeParse({ ...valid, token: '' }).success).toBe(false);
  });
});
