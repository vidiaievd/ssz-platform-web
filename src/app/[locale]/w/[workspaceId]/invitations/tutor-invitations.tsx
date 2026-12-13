import Link from 'next/link';
import { MailCheck, UserPlus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { getTutoringInvitations } from '@/features/invitations/api/queries';
import { SeatsBadge } from '@/features/school-seats/components/seats-badge';
import { WritableOnly } from '@/features/school-lifecycle';
import { wsHref } from '@/features/workspaces/lib/href';
import { TutoringInvitationsTableClient } from './tutoring-invitations-client';

type Props = { workspaceId: string; schoolId: string };

export async function TutorInvitations({ workspaceId, schoolId }: Props) {
  const [t, tStudents] = await Promise.all([
    getTranslations('Invitations.page'),
    getTranslations('Tutor.students'),
  ]);
  const invitations = await getTutoringInvitations();
  const pendingCount = invitations.filter((i) => i.status === 'pending').length;

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-page mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MailCheck className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <h1 className="text-xl font-semibold">{t('title')}</h1>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {pendingCount > 0 ? t('pendingSummary', { count: pendingCount }) : t('noPending')}
          </p>
        </div>
        {/* The list has nothing to send from; the dialog lives on the roster (`?enroll=1`). */}
        <Button size="sm" asChild>
          <WritableOnly>
            <Link href={`${wsHref(workspaceId, 'students')}?enroll=1`}>
              <UserPlus className="mr-1.5 h-4 w-4" aria-hidden />
              {tStudents('invite')}
            </Link>
          </WritableOnly>
        </Button>
      </div>

      <SeatsBadge schoolId={schoolId} />

      {/* Role/group columns auto-hidden (all STUDENT, no groups) */}
      <TutoringInvitationsTableClient invitations={invitations} />
    </main>
  );
}
