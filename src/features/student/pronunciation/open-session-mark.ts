/**
 * A note in this browser that a session was left open (plan 91, 1.8-38). The engine resumes an
 * open session on «start», but the page cannot tell before asking — after a reload it offered
 * «Begin» and «a short check if you are new here» to a learner halfway through. The mark only
 * picks the words; the engine still decides what opens.
 */
const KEY = 'ssz:sound-session:open';

interface Mark {
  attemptId: string;
  expiresAt: string | null;
}

export function markSessionOpen(attemptId: string, expiresAt: string | null): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ attemptId, expiresAt } satisfies Mark));
  } catch {
    // No storage (private mode, quota): the screen says «Begin», as before.
  }
}

export function clearSessionOpen(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

/** A session marked open and not past the engine's expiry; a mark without one is not trusted. */
export function hasOpenSession(now: number = Date.now()): boolean {
  let mark: Partial<Mark> | null;
  try {
    mark = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Mark> | null;
  } catch {
    return false;
  }
  if (mark === null || typeof mark.attemptId !== 'string') return false;
  const until = typeof mark.expiresAt === 'string' ? Date.parse(mark.expiresAt) : NaN;
  return Number.isFinite(until) ? until > now : false;
}
