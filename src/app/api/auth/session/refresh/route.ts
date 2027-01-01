import { NextResponse, type NextRequest } from 'next/server';

import { readAccessToken } from '@/lib/auth/cookies';
import { attemptRefresh } from '@/lib/auth/refresh';
import { DEFAULT_LOCALE, LOCALES } from '@/lib/i18n/config';
import { loadMessages } from '@/lib/i18n/messages';

/**
 * Renew the session for a navigation, then send the visitor where they were going.
 *
 * `proxy.ts` sends a page request here when the access-token cookie has expired and the
 * refresh cookie has not. It cannot do the work itself: middleware runs on every request,
 * in isolates that share no state, so a page that fans out ten requests would fan out ten
 * rotations of the same refresh token — and auth-service reads the second presentation of
 * a rotated token as theft and revokes every session the user has.
 *
 * A navigation is one request, and a Route Handler is a place where cookies may be
 * written, so both halves of the problem are solved by moving the refresh here. The
 * single-flight lock inside `attemptRefresh` covers whatever else races with it in this
 * process.
 */

/** The path to return to: same-origin, absolute, and never this route again. */
function safeNext(raw: string | null): string | null {
  if (!raw) return null;
  // `//host` and `/\host` are protocol-relative — a redirect off this origin entirely.
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null;
  if (raw.startsWith('/api/auth/session/refresh')) return null;
  return raw;
}

/** The locale of the path we were sent from, so the login page speaks the same language. */
function localeOf(next: string | null): string {
  const first = next?.split('/')[1] ?? '';
  return (LOCALES as readonly string[]).includes(first) ? first : DEFAULT_LOCALE;
}

/**
 * The auth service did not answer, and the session is still good (plan 91, 1.8-224): say so and
 * offer the same page again. Not the login page — the visitor is signed in, and a password would
 * not get past a service that is down. Not a redirect either: `proxy.ts` would send it back here.
 */
async function outagePage(locale: string, next: string): Promise<NextResponse> {
  const { Errors: t } = await loadMessages(locale);
  // `URL` percent-encodes quotes and angle brackets, so the path is safe inside the attribute
  // once its ampersands are escaped.
  const url = new URL(next, 'http://same-origin');
  const href = `${url.pathname}${url.search}`
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;');
  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${t.boundary_title}</title>
</head>
<body style="min-height:90vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;padding:1.5rem;text-align:center;font-family:system-ui,sans-serif">
<main role="alert">
<h1 style="font-size:1.25rem;margin:0 0 1rem">${t.upstream_unavailable}</h1>
<a href="${href}">${t.retry}</a>
</main>
</body>
</html>`;
  return new NextResponse(html, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '10',
    },
  });
}

export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get('next'));
  const locale = localeOf(next);

  const loginUrl = new URL(`/${locale}/login`, request.url);
  if (next) loginUrl.searchParams.set('redirect', next.slice(locale.length + 1) || '/');

  const refreshed = await attemptRefresh();
  if (refreshed === 'unavailable') return outagePage(locale, next ?? `/${locale}`);
  if (refreshed === 'refused') return NextResponse.redirect(loginUrl);

  /*
    The renewed token has to be readable before we send anyone back, or the redirect
    lands on a page whose access cookie is still missing — and `proxy.ts` would send it
    straight back here, forever. A refresh that reports success without leaving a token
    behind is a bug somewhere else; here it is simply not a session.
  */
  const token = await readAccessToken();
  if (!token) return NextResponse.redirect(loginUrl);

  return NextResponse.redirect(new URL(next ?? `/${locale}`, request.url));
}
