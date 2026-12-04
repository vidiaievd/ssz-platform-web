'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

import { Link, useRouter } from '@/lib/i18n/navigation';
import { track } from '@/lib/analytics/track';
import { UserRegisterForm } from '@/features/auth/components/user-register-form';

/**
 * `/register` is the learner's form at once (plan 97, Р7); teachers and tutors take the small
 * «I teach» link. Creating a school is off the public path while the school side is frozen —
 * `/register/school` stays for invitations and design partners.
 */
export default function RegisterPage() {
  const t = useTranslations('Auth.RegisterHub');
  const tStudent = useTranslations('Auth.RegisterStudent');
  const tInvite = useTranslations('Auth.Register');
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const prefillEmail = searchParams.get('email') ?? undefined;
  // `teacher` is never self-assigned: accepting the invitation gives it (links sent before plan 97 still carry it).
  const inviteRole = searchParams.get('role') === 'school_admin' ? 'school_admin' : 'student';
  const legacyOrgStep = searchParams.get('step') === 'org';

  useEffect(() => {
    if (legacyOrgStep) {
      router.replace('/register/tutor');
      return;
    }
    track({ name: 'register_started' });
  }, [legacyOrgStep, router]);

  if (legacyOrgStep) return null;

  // Invite flow: the invitation's address, locked.
  if (inviteToken) {
    return (
      <div className="flex flex-col gap-6">
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-(--ssz-text-primary)">{tInvite('title')}</h1>
        </div>
        <UserRegisterForm
          role={inviteRole}
          prefillEmail={prefillEmail}
          next={`/invite/${inviteToken}`}
          inviteToken={inviteToken}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-(--ssz-text-primary)">{tStudent('title')}</h1>
        <p className="mt-1 text-sm text-(--ssz-text-muted)">{tStudent('subtitle')}</p>
      </div>

      <ul className="flex flex-col gap-2">
        {(['1', '2', '3'] as const).map((n) => (
          <li key={n} className="flex items-center gap-2 text-sm text-(--ssz-text-secondary)">
            <Check className="size-4 shrink-0 text-(--ssz-text-link)" aria-hidden />
            {tStudent(`valueProp.${n}`)}
          </li>
        ))}
      </ul>

      <UserRegisterForm role="student" />

      <p className="text-center text-xs text-(--ssz-text-muted)">
        <Link
          href="/register/tutor"
          onClick={() => track({ name: 'register_role_selected', role: 'tutor' })}
          className="hover:text-(--ssz-text-primary) hover:underline"
        >
          {t('iTeach')}
        </Link>
      </p>
    </div>
  );
}
