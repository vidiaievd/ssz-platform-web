'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Link, useRouter } from '@/lib/i18n/navigation';
import { Button } from '@/components/ui/button';

import { verifyEmailConfirmAction } from '../actions/verify-email';
import { resolvePostLoginPath } from '../utils/resolve-post-login-path';
import { POST_VERIFY_NEXT_KEY } from './check-email-screen';
import { track } from '@/lib/analytics/track';

type VerifyEmailStatusProps = {
  token: string;
  /** Post-verification redirect (e.g. /invite/{inviteToken}). */
  next?: string;
  /**
   * The letter was asked for in the VoxOrd app (`client=mobile` on the link, plan 97, §3): the
   * learner opened it on the phone and belongs back in the app — say so instead of taking them
   * into the web cabinet. The browser session still opens; «continue in the browser» uses it.
   */
  fromApp?: boolean;
};

export function VerifyEmailStatus({ token, next, fromApp = false }: VerifyEmailStatusProps) {
  const t = useTranslations('Auth.VerifyEmail');
  const router = useRouter();
  const [status, setStatus] = useState<'verifying' | 'success' | 'signIn' | 'error'>('verifying');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const calledRef = useRef(false);

  useEffect(() => {
    if (calledRef.current) return;
    calledRef.current = true;
    track({ name: 'verify_opened' });

    verifyEmailConfirmAction(token).then((result) => {
      if (!result.ok) {
        track({ name: 'verify_failed', code: result.error.code });
        setStatus('error');
        setErrorCode(result.error.code);
        return;
      }
      if (result.value.signInRequired) {
        setStatus('signIn');
        return;
      }
      track({ name: 'verify_succeeded' });
      setStatus('success');
      // Priority: auto-accepted invite redirect (server-side, cross-browser safe)
      // → explicit next prop → localStorage fallback → workspace resolver.
      const destination =
        result.value.acceptedInviteRedirect ??
        next ??
        localStorage.getItem(POST_VERIFY_NEXT_KEY) ??
        resolvePostLoginPath({ roles: result.value.roles, hasStudentProfile: false, hasTutorProfile: false });
      localStorage.removeItem(POST_VERIFY_NEXT_KEY);
      if (fromApp) setDestination(destination);
      else router.replace(destination);
    });
  }, [token, router, next, fromApp]);

  if (status === 'verifying') {
    return (
      <div>
        <p className="text-center text-sm text-(--ssz-text-muted)">{t('verifying')}</p>
      </div>
    );
  }

  if (status === 'success' && fromApp) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="font-semibold text-(--ssz-text-primary)">{t('appTitle')}</p>
        <p className="text-sm text-(--ssz-text-muted)">{t('appDescription')}</p>
        {destination && (
          <Link href={destination} className="text-sm text-(--ssz-text-link) hover:underline">
            {t('continueInBrowser')}
          </Link>
        )}
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="font-semibold text-(--ssz-text-primary)">{t('successTitle')}</p>
        <p className="text-sm text-(--ssz-text-muted)">{t('successDescription')}</p>
      </div>
    );
  }

  if (status === 'signIn') {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="font-semibold text-(--ssz-text-primary)">{t('signInRequiredTitle')}</p>
        <p className="text-sm text-(--ssz-text-muted)">
          {fromApp ? t('appSignInRequired') : t('signInRequiredDescription')}
        </p>
        <Button asChild size="sm" variant={fromApp ? 'outline' : undefined}>
          <Link href="/login">{fromApp ? t('continueInBrowser') : t('signInRequiredAction')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="font-semibold text-error">{t('errorTitle')}</p>
      <p className="text-sm text-(--ssz-text-muted)">
        {errorCode === 'not_found' ? t('errorExpired') : t('errorDescription')}
      </p>
      {/* The code screen asks for the address when it does not know it, and sends a new letter. */}
      <Button asChild variant="outline" size="sm">
        <Link href="/verify-email">{t('resend')}</Link>
      </Button>
      <Link href="/login" className="text-sm text-(--ssz-text-link) hover:underline">
        {t('signIn')}
      </Link>
    </div>
  );
}
