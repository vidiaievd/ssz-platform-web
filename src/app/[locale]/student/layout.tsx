import { redirect } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';

import { requireRole } from '@/lib/auth/protect';
import { getQueryClient } from '@/lib/query/client';
import { getMyProfile } from '@/features/profile/api/get-my-profile';
import { getStudentIntake } from '@/features/profile/api/get-student-intake';
import { profileKeys } from '@/features/profile/api/keys';
import { AppShell } from '@/components/shared/app-shell';
import { getEntitlements } from '@/features/entitlements/api/get-entitlements';
import { EntitlementsProvider } from '@/features/entitlements';
import { SchoolNotActiveNotice } from '@/features/school-lifecycle';
import { GLOBAL_NAMESPACES, STUDENT_NAMESPACES } from '@/lib/i18n/messages';
import { pickMessages } from '@/lib/i18n/pick-messages';

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole('student');
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);

  // Onboarding is owed until the questionnaire is saved (plan 97): a student row alone proves nothing —
  // a setting saved from VoxOrd creates an empty one. An unreadable questionnaire lets the learner in.
  const intake = await getStudentIntake();
  if (intake && !intake.onboardingCompletedAt) redirect(`/${locale}/onboarding`);

  const queryClient = getQueryClient();
  // The learner's own rights — what they get without a school paying (plan 78 §7).
  const [entitlements] = await Promise.all([
    getEntitlements(),
    queryClient.prefetchQuery({
      queryKey: profileKeys.me(),
      queryFn: getMyProfile,
    }),
  ]);

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={pickMessages(messages, [...GLOBAL_NAMESPACES, ...STUDENT_NAMESPACES])}
    >
      <HydrationBoundary state={dehydrate(queryClient)}>
        <EntitlementsProvider entitlements={entitlements}>
          <AppShell variant="student" user={user}>
            <SchoolNotActiveNotice />
            {children}
          </AppShell>
        </EntitlementsProvider>
      </HydrationBoundary>
    </NextIntlClientProvider>
  );
}
