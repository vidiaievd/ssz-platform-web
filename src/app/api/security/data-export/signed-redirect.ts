import 'server-only';

import { NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';
import type { DataExportLinkProblem } from '@/features/account/types/data-export';

const SECURITY_PAGE = '/account/security';

/**
 * Asks operations-service for a fresh one-hour link and sends the browser there (plan 96, step 19).
 * The archive's own `files.json` and the security screen both point at our route, never at storage,
 * so a link works for as long as the archive lives, signed anew on every click.
 *
 * Whatever goes wrong lands on the security screen, not on a bare error: signed out → sign in and
 * come back to it; anything else → the screen with `?dataExport=<problem>`, which says what happened.
 */
export async function redirectToSignedLink(request: Request, path: string): Promise<NextResponse> {
  try {
    const link = await serverFetch<{ url: string; expiresAt: string }>({
      service: 'operations',
      path,
      expectedErrorStatuses: [404, 409, 410],
    });
    return NextResponse.redirect(link.url);
  } catch (e) {
    if (isAppError(e) && e.code === 'unauthenticated') {
      const login = new URL('/login', request.url);
      login.searchParams.set('redirect', SECURITY_PAGE);
      return NextResponse.redirect(login);
    }
    const screen = new URL(SECURITY_PAGE, request.url);
    screen.searchParams.set('dataExport', problemOf(e));
    return NextResponse.redirect(screen);
  }
}

function problemOf(e: unknown): DataExportLinkProblem {
  if (!isAppError(e)) return 'unavailable';
  const message = (e.details as { message?: unknown } | null | undefined)?.message;
  if (e.code === 'gone') return message === 'FILE_GONE' ? 'file_gone' : 'expired';
  if (e.code === 'conflict') return 'not_ready';
  if (e.code === 'not_found' || e.code === 'validation') return 'not_found';
  return 'unavailable';
}
