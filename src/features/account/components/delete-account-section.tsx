'use client';

import { useState, useTransition } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { Link } from '@/lib/i18n/navigation';

import { deleteAccountAction, type DeletionRefusal } from '../actions/delete-account';

type Step = { kind: 'idle' } | { kind: 'password' } | { kind: 'done'; purgeAfter: string };

/**
 * «Удалить аккаунт» (plan 91, 1.8-54): the web's counterpart of the phone's screen. Two steps —
 * what happens, then the password — and the date after which the account is gone. auth-service
 * takes self-deletion from a student-only account; anyone else is told to contact support.
 */
export function DeleteAccountSection() {
  const t = useTranslations('Account.security.deleteAccount');
  const format = useFormatter();
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [password, setPassword] = useState('');
  const [refusal, setRefusal] = useState<DeletionRefusal | 'failed' | null>(null);
  const [isPending, startTransition] = useTransition();

  function confirm() {
    setRefusal(null);
    startTransition(async () => {
      const result = await deleteAccountAction(password);
      if (result.ok) setStep({ kind: 'done', purgeAfter: result.purgeAfter });
      else setRefusal(result.refusal);
    });
  }

  if (step.kind === 'done') {
    const date = format.dateTime(new Date(step.purgeAfter), { dateStyle: 'long' });
    return (
      <section className="space-y-3 max-w-xl" aria-live="polite">
        <h2 className="text-base font-semibold">{t('doneTitle')}</h2>
        <p className="text-sm text-(--ssz-text-muted)">{t('doneBody', { date })}</p>
        <Button asChild variant="outline">
          <Link href="/">{t('doneHome')}</Link>
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-3 max-w-xl">
      <h2 className="text-base font-semibold">{t('title')}</h2>
      <p className="text-sm text-(--ssz-text-muted)">{t('body')}</p>
      {step.kind === 'idle' ? (
        <Button variant="outline" className="text-error" onClick={() => setStep({ kind: 'password' })}>
          {t('continue')}
        </Button>
      ) : (
        <div className="space-y-3">
          <label className="block text-sm" htmlFor="delete-account-password">
            {t('passwordHint')}
          </label>
          <Input
            id="delete-account-password"
            type="password"
            autoComplete="current-password"
            placeholder={t('password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {refusal && (
            <Alert variant={refusal === 'contact_support' ? 'warning' : 'error'}>
              {t(refusal === 'wrong_password' ? 'wrongPassword' : refusal === 'contact_support' ? 'contactSupport' : refusal)}
            </Alert>
          )}
          <div className="flex gap-2">
            <Button variant="danger" onClick={confirm} loading={isPending} disabled={!password || isPending}>
              {t('confirm')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setStep({ kind: 'idle' });
                setPassword('');
                setRefusal(null);
              }}
            >
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
