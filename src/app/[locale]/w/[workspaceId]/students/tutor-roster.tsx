import { Suspense } from 'react';
import { getTranslations, getLocale } from 'next-intl/server';
import { Users, UserPlus } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { formatRelative } from '@/lib/i18n/formatters';
import type { Locale } from '@/lib/i18n/config';
import { getTutorWorkspace } from '@/features/tutoring/api/get-tutor-workspace';
import { wsHref } from '@/features/workspaces/lib/href';
import { getGroupsForSelect, getStudents } from '@/features/students/api/queries';
import { EnrollShell } from '@/features/students/components/enroll-shell';
import { SeatsBadge } from '@/features/school-seats/components/seats-badge';
import { TutorStudentsSearch } from '@/features/tutoring/components/tutor-students-search';
import { TutorRosterList } from '@/features/tutoring/components/tutor-roster-list';
import type { RosterRow } from '@/features/tutoring/components/tutor-roster-list';
import { CreateTutorGroupDialog } from '@/features/tutoring/components/create-tutor-group-dialog';
import { splitRosterByGroup } from '@/features/tutoring/lib/roster-groups';
import { WritableOnly } from '@/features/school-lifecycle';

type Props = {
  params: Promise<{ workspaceId: string; locale: string }>;
  searchParams: Promise<{ q?: string }>;
};

export async function TutorRoster({ params, searchParams }: Props) {
  const { workspaceId } = await params;
  const { q } = await searchParams;
  const [t, locale] = await Promise.all([getTranslations('Tutor.students'), getLocale()]);

  const workspace = await getTutorWorkspace();
  if (!workspace) {
    return (
      <main className="p-4 sm:p-6 lg:p-8 max-w-page mx-auto">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-2 text-sm text-destructive">{t('loadFailed')}</p>
      </main>
    );
  }

  const [{ items: all }, workspaceGroups] = await Promise.all([
    getStudents(workspace.schoolId, { search: q }),
    getGroupsForSelect(workspace.schoolId),
  ]);
  // The roster endpoint ignores ?search, so the school screen filters in the browser;
  // here the whole list is already on the server, so filter it where it is.
  const needle = q?.trim().toLowerCase() ?? '';
  const students = needle
    ? all.filter(
        (s) =>
          s.name.toLowerCase().includes(needle) || s.email.toLowerCase().includes(needle),
      )
    : all;
  // The invitation dialog (`?enroll=1`), as on a school's roster: a tutor's invitation is a school
  // invitation of their workspace (plan 91, 1.8-50). The invitations page only lists them — the
  // button used to lead there, to a page with nothing to send from (block 1.5).
  const inviteHref = `${wsHref(workspaceId, 'students')}?enroll=1`;
  // The hidden group holds everybody; a learner is put in one of the tutor's own groups or none.
  const ownGroups = workspaceGroups.filter((g) => !g.isDefault);

  const { groups, solo } = splitRosterByGroup(students);
  const toRow = (s: (typeof students)[number]): RosterRow => ({
    student: s,
    href: wsHref(workspaceId, `students/${s.userId}`),
    lastSeenLabel: s.lastSeen
      ? formatRelative(new Date(s.lastSeen), locale as Locale)
      : t('neverSeen'),
  });

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-page mx-auto space-y-6">
      <SeatsBadge schoolId={workspace.schoolId} />

      <Suspense>
        <EnrollShell schoolId={workspace.schoolId} groups={ownGroups} />
      </Suspense>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {/* The count is the roster, not the search result — a filter must not read
                as though the tutor lost their students. */}
            {t('count', { count: all.length })}
            {needle && students.length !== all.length ? ` · ${t('matching', { count: students.length })}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* A group is made from people who are already here, so the picker has nothing
              to offer until somebody has accepted an invitation. */}
          {all.length > 0 && (
            <WritableOnly>
              <CreateTutorGroupDialog
                workspaceId={workspace.schoolId}
                candidates={all.map((s) => ({
                  userId: s.userId,
                  name: s.name,
                  email: s.email,
                  avatarUrl: s.avatarUrl ?? null,
                }))}
              />
            </WritableOnly>
          )}
          <Button size="sm" asChild>
            <WritableOnly>
              <Link href={inviteHref}>
                <UserPlus className="mr-1.5 h-4 w-4" aria-hidden />
                {t('invite')}
              </Link>
            </WritableOnly>
          </Button>
        </div>
      </div>

      <TutorStudentsSearch />

      {students.length === 0 ? (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <Users className="h-12 w-12 text-muted-foreground/40" aria-hidden />
          <div className="space-y-1">
            <p className="text-base font-medium">{q ? t('emptyFiltered') : t('emptyTitle')}</p>
            {!q && <p className="text-sm text-muted-foreground">{t('emptyBody')}</p>}
          </div>
          {!q && (
            <Button size="sm" asChild>
              <WritableOnly>
                <Link href={inviteHref}>
                  <UserPlus className="mr-1.5 h-4 w-4" aria-hidden />
                  {t('invite')}
                </Link>
              </WritableOnly>
            </Button>
          )}
        </div>
      ) : (
        <TutorRosterList
          groups={groups.map((g) => ({
            id: g.id,
            name: g.name,
            href: wsHref(workspaceId, `groups/${g.id}`),
            level: g.level,
            scheduleSummary: g.scheduleSummary,
            rows: g.students.map(toRow),
          }))}
          solo={solo.map(toRow)}
          expandAll={Boolean(needle)}
        />
      )}
    </main>
  );
}
