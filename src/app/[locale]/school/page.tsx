import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';

import { getWorkspaces } from '@/features/workspaces/api/get-workspaces';
import { STAFF_ROLES } from '@/features/workspaces/types';
import { getCurrentUser } from '@/features/auth/api/get-current-user';
import { isAppError } from '@/lib/errors';
import type { WorkspaceContext } from '@/features/workspaces/types';
import { wsHref } from '@/features/workspaces/lib/href';

function resolveContextUrl(
  key: string,
  contexts: WorkspaceContext[],
  locale: string,
): string | null {
  if (key.startsWith('school:')) {
    const schoolId = key.slice('school:'.length);
    const ctx = contexts.find((c) => c.type === 'school' && c.schoolId === schoolId);
    if (!ctx || ctx.type !== 'school') return null;
    return `/${locale}${wsHref(ctx.schoolSlug, 'dashboard')}`;
  }
  if (key === 'private_tutor') {
    const ctx = contexts.find((c) => c.type === 'private_tutor');
    if (!ctx || ctx.type !== 'private_tutor') return null;
    return `/${locale}/tutor`;
  }
  if (key === 'student') {
    const ctx = contexts.find((c) => c.type === 'student');
    if (!ctx) return null;
    return `/${locale}/student/dashboard`;
  }
  return null;
}

export default async function SchoolIndexPage() {
  const locale = await getLocale();

  let workspaces: Awaited<ReturnType<typeof getWorkspaces>> | null = null;
  let workspacesError: string | null = null;
  try {
    workspaces = await getWorkspaces();
  } catch (err) {
    // Nobody knows who is asking: the error boundary says the service is down.
    if (isAppError(err) && err.code === 'upstream_unavailable') throw err;
    console.error('[school/page] getWorkspaces failed:', err);
    workspacesError = err instanceof Error ? err.message : 'Failed to load workspaces';
  }

  if (workspacesError || !workspaces) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center p-8 text-center">
        <p className="text-sm text-destructive">
          {workspacesError ?? 'Unable to load your workspaces. Please refresh or try again later.'}
        </p>
      </main>
    );
  }

  const { contexts, lastActiveContextKey } = workspaces;
  const user = await getCurrentUser();
  const roles = user?.roles ?? [];

  // Restore last active context if it still exists.
  // Skip student restoration for users with teacher role — the school workspace
  // must win even when a user holds both roles.
  if (lastActiveContextKey) {
    const skipStudent = lastActiveContextKey === 'student' && roles.includes('teacher');
    if (!skipStudent) {
      const target = resolveContextUrl(lastActiveContextKey, contexts, locale);
      if (target) redirect(target);
    }
  }

  // Default priority: school (staff role) → private tutor → teacher pending → student
  const schoolCtx = contexts.find(
    (c) => c.type === 'school' && STAFF_ROLES.includes(c.role),
  );
  if (schoolCtx && schoolCtx.type === 'school') {
    redirect(`/${locale}${wsHref(schoolCtx.schoolSlug, 'dashboard')}`);
  }

  const tutorCtx = contexts.find((c) => c.type === 'private_tutor');
  if (tutorCtx && tutorCtx.type === 'private_tutor') {
    redirect(`/${locale}/tutor`);
  }

  // Teacher role is checked before student context: a user can hold both roles
  // (e.g. was a student before being invited as a teacher). The school workspace
  // must win — the student context would otherwise silently redirect them away.
  if (roles.includes('teacher')) {
    redirect(`/${locale}/teacher/pending`);
  }

  const studentCtx = contexts.find((c) => c.type === 'student');
  if (studentCtx) {
    redirect(`/${locale}/student/dashboard`);
  }

  // No contexts — send to onboarding based on global roles
  if (roles.includes('school_admin')) {
    redirect(`/${locale}/onboarding/school`);
  }
  if (roles.includes('tutor')) {
    redirect(`/${locale}/onboarding`);
  }

  redirect(`/${locale}/student/dashboard`);
}
