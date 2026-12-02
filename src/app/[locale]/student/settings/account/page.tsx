import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';

/** The account is the person's: email, password, sessions and deletion live under /account/security. */
export default async function StudentAccountSettingsPage() {
  const locale = await getLocale();
  redirect(`/${locale}/account/security`);
}
