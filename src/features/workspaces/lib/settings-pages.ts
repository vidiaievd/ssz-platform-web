import type { SchoolRole } from '@/features/school/types';

import type { WorkspaceKind } from '../api/resolve-workspace';

export type SettingsPage =
  | 'school'
  | 'profile'
  | 'account'
  | 'notifications'
  | 'review'
  | 'assistant'
  | 'precheck'
  | 'progress'
  | 'recipe'
  | 'danger';

const WORKSPACE_PAGES: readonly SettingsPage[] = [
  'profile',
  'account',
  'notifications',
  'review',
  'progress',
];

/**
 * Which settings pages a role reaches in a workspace, in nav order — plan 65, Q1 and Q2.
 *
 * Owners and administrators run the workspace and see all of it. A content admin sets the
 * teaching standard and nothing else, so the lesson recipe is the one page they reach.
 *
 * The recipe is a school's page only: a tutor's courses are not tied to their SOLO
 * workspace, inherit nothing from it, and a recipe saved there would check no lesson.
 *
 * The assistant page (plan 83, step 3c) is there only when the plan carries
 * `ai.student_assist`: without it the school pays for nobody whatever is saved, so there is
 * nothing to choose. organization-service refuses the save without the key anyway.
 *
 * The danger zone (plan 90, block 9, step 5) is the owner's, and a school's: a SOLO workspace
 * is never deleted by its tutor (`SOLO_WORKSPACE_NOT_DELETABLE`); only an administrator closes it.
 *
 * The check-before-hand-in page (plan 84, step 9) follows the same rule for `ai.practice`.
 *
 * The school page (logo, name, description, contacts; plan 90 §8, step 11) comes first for a
 * school's owner and administrators; a SOLO workspace's name is the tutor's and has no page.
 */
export function settingsPagesFor(
  role: SchoolRole | null,
  kind: WorkspaceKind,
  {
    studentAssist = false,
    aiPractice = false,
  }: { studentAssist?: boolean; aiPractice?: boolean } = {},
): SettingsPage[] {
  const recipe: SettingsPage[] = kind === 'SCHOOL' ? ['recipe'] : [];
  if (role === 'OWNER' || role === 'ADMIN') {
    const pages = WORKSPACE_PAGES.flatMap((page): SettingsPage[] =>
      page === 'review'
        ? [
            page,
            ...(studentAssist ? (['assistant'] as const) : []),
            ...(aiPractice ? (['precheck'] as const) : []),
          ]
        : [page],
    );
    const school: SettingsPage[] = kind === 'SCHOOL' ? ['school'] : [];
    const danger: SettingsPage[] = role === 'OWNER' && kind === 'SCHOOL' ? ['danger'] : [];
    return [...school, ...pages, ...recipe, ...danger];
  }
  if (role === 'CONTENT_ADMIN') return recipe;
  return [];
}

/** Pages that only send the caller to their own account (`/account/...`), out of the workspace's settings. */
const ACCOUNT_PAGES: ReadonlySet<SettingsPage> = new Set(['profile', 'account', 'notifications']);

/**
 * The page `settings` opens on: the first one that belongs to the workspace. A SOLO owner's list
 * starts with `profile`, which redirects to the account, so opening settings used to drop the
 * workspace's nav (review, progress) out of sight. Only account pages → the first of them.
 */
export function landingSettingsPage(pages: readonly SettingsPage[]): SettingsPage | undefined {
  return pages.find((page) => !ACCOUNT_PAGES.has(page)) ?? pages[0];
}

/** The roles content-service lets change the recipe; an administrator only reads it. */
export function canEditRecipe(role: SchoolRole | null): boolean {
  return role === 'OWNER' || role === 'CONTENT_ADMIN';
}
