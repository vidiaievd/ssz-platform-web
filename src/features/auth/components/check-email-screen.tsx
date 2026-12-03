'use client';

import { useEffect, useState, useTransition } from 'react';
import { Mail } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link, useRouter } from '@/lib/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { track } from '@/lib/analytics/track';
import { resendVerificationAction, verifyEmailCodeAction } from '../actions/verify-email';
import { useAuthRefusalMessage } from '../hooks/use-auth-refusal-message';
import { resolvePostLoginPath } from '../utils/resolve-post-login-path';
import { VerificationCodeInput } from './verification-code-input';

export const POST_VERIFY_NEXT_KEY = 'post-verify-next';

/** auth sends nothing within 60 seconds of the last letter, so the button waits as long. */
export const RESEND_COOLDOWN_SECONDS = 60;

type Props = {
  /** When set, persisted so the email-link verify page can redirect there too. */
  next?: string;
  /** The address registration (or a refused sign-in) left behind; asked for when unknown. */
  email?: string;
  /** A letter went out just now (right after registration) — the resend button starts waiting. */
  justSent?: boolean;
};

type Problem =
  | { kind: 'invalid'; attemptsLeft: number }
  | { kind: 'expired' }
  | { kind: 'unavailable' }
  | { kind: 'message'; text: string };

/**
 * "Check your email" (plan 97, §3): the six-digit code from the letter opens the session right
 * here; the link in the same letter is the fallback and works as before.
 */
export function CheckEmailScreen({ next, email: knownEmail, justSent = false }: Props) {
  const t = useTranslations('Auth.VerifyEmail');
  const tErrors = useTranslations('Errors');
  const refusalMessage = useAuthRefusalMessage();
  const router = useRouter();
  const [email, setEmail] = useState(knownEmail ?? '');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [signInRequired, setSignInRequired] = useState(false);
  const [isVerifying, startVerify] = useTransition();
  const [isResending, startResend] = useTransition();
  const [cooldown, setCooldown] = useState(justSent ? RESEND_COOLDOWN_SECONDS : 0);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (next) {
      localStorage.setItem(POST_VERIFY_NEXT_KEY, next);
    } else {
      localStorage.removeItem(POST_VERIFY_NEXT_KEY);
    }
  }, [next]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const addressMissing = !knownEmail && !email.trim();

  function submit(value: string) {
    if (value.length !== 6 || addressMissing) return;
    setProblem(null);
    startVerify(async () => {
      const result = await verifyEmailCodeAction({ code: value, email: knownEmail ? undefined : email });
      if (!result.ok) {
        setProblem({ kind: 'message', text: refusalMessage(result.error) ?? tErrors('unknown') });
        return;
      }
      const outcome = result.value;
      switch (outcome.kind) {
        case 'session': {
          track({ name: 'verify_succeeded' });
          const destination =
            outcome.acceptedInviteRedirect ??
            next ??
            localStorage.getItem(POST_VERIFY_NEXT_KEY) ??
            resolvePostLoginPath({ roles: outcome.roles, hasStudentProfile: false, hasTutorProfile: false });
          localStorage.removeItem(POST_VERIFY_NEXT_KEY);
          router.replace(destination);
          return;
        }
        case 'sign_in_required':
          setSignInRequired(true);
          return;
        case 'invalid':
          track({ name: 'verify_failed', code: 'VERIFICATION_CODE_INVALID' });
          setCode('');
          setProblem(outcome.attemptsLeft > 0 ? outcome : { kind: 'expired' });
          return;
        default:
          track({ name: 'verify_failed', code: outcome.kind });
          setCode('');
          setProblem(outcome);
      }
    });
  }

  function handleResend() {
    if (addressMissing) return;
    startResend(async () => {
      const result = await resendVerificationAction(knownEmail ? undefined : email);
      if (!result.ok) {
        setProblem({ kind: 'message', text: tErrors('unknown') });
        return;
      }
      track({ name: 'verify_resent' });
      setResent(true);
      setProblem(null);
      setCode('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    });
  }

  if (signInRequired) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="font-semibold text-(--ssz-text-primary)">{t('signInRequiredTitle')}</p>
        <p className="text-sm text-(--ssz-text-muted)">{t('signInRequiredDescription')}</p>
        <Button asChild size="sm">
          <Link href="/login">{t('signInRequiredAction')}</Link>
        </Button>
      </div>
    );
  }

  const problemText =
    problem?.kind === 'invalid'
      ? t('code.invalid', { attemptsLeft: problem.attemptsLeft })
      : problem?.kind === 'expired'
        ? t('code.expired')
        : problem?.kind === 'unavailable'
          ? t('code.unavailable')
          : problem?.kind === 'message'
            ? problem.text
            : null;

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div
        className="flex size-16 items-center justify-center rounded-full"
        style={{ background: 'oklch(var(--ssz-primary-ch) / 0.12)' }}
      >
        <Mail className="size-8" style={{ color: 'oklch(var(--ssz-primary-ch))' }} aria-hidden />
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-(--ssz-text-primary)">{t('checkTitle')}</h1>
        <p className="max-w-xs text-sm text-(--ssz-text-muted)">
          {knownEmail ? t.rich('code.sentTo', { email: knownEmail, b: (c) => <strong>{c}</strong> }) : t('code.body')}
        </p>
      </div>

      {!knownEmail && (
        <Field label={t('code.emailLabel')} htmlFor="verify-email" className="w-full text-left">
          <Input
            id="verify-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isVerifying}
          />
        </Field>
      )}

      <form
        className="flex w-full flex-col items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit(code);
        }}
      >
        <VerificationCodeInput
          label={t('code.label')}
          value={code}
          onChange={setCode}
          onComplete={submit}
          disabled={isVerifying}
          hasError={problem !== null}
        />
        {problemText && (
          <p role="alert" className="text-sm text-error">
            {problemText}
          </p>
        )}
        <Button type="submit" className="w-full" loading={isVerifying} disabled={code.length !== 6 || addressMissing}>
          {t('code.submit')}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleResend}
          loading={isResending}
          disabled={cooldown > 0 || addressMissing}
        >
          {cooldown > 0 ? t('code.resendIn', { seconds: cooldown }) : t('resend')}
        </Button>
        {resent && cooldown > 0 && <p className="text-xs text-(--ssz-text-muted)">{t('resendSuccess')}</p>}
      </div>

      <p className="text-xs text-(--ssz-text-muted)">{t('code.linkFallback')}</p>

      <div className="flex flex-col items-center gap-1 text-sm">
        <Link href="/register" className="text-(--ssz-text-link) hover:underline">
          {t('code.changeEmail')}
        </Link>
        <Link href="/login" className="text-(--ssz-text-link) hover:underline">
          {t('signIn')}
        </Link>
      </div>
    </div>
  );
}
