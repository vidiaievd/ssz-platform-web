/**
 * How often a learner on the free plan reads the one quiet line about paid AI review (platform
 * plan 91, phase 1a, point 7 — the owner's rule: «if a free account is shown it all the time,
 * the app will not take off»).
 *
 * - the line sits only on the result card of a free-form exercise, never in a modal, a banner
 *   or the lesson;
 * - at most `perSession` result cards per browser session carry it (the card it was first put
 *   on keeps it while it is on screen — a re-render does not take it away);
 * - once the learner closes it, it stays away for `quietDays`.
 *
 * Both numbers are settings: `NEXT_PUBLIC_PLUS_HINT_PER_SESSION` (default 1) and
 * `NEXT_PUBLIC_PLUS_HINT_QUIET_DAYS` (default 14). The state lives in the browser only — it is a
 * courtesy, not a right, and losing it costs one more quiet line.
 */
export interface PlusHintSettings {
  perSession: number;
  quietDays: number;
}

function numberFrom(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

export const PLUS_HINT_SETTINGS: PlusHintSettings = {
  perSession: numberFrom(process.env.NEXT_PUBLIC_PLUS_HINT_PER_SESSION, 1),
  quietDays: numberFrom(process.env.NEXT_PUBLIC_PLUS_HINT_QUIET_DAYS, 14),
};

/** sessionStorage: the attempts whose result card carried the line in this session. */
export const SESSION_KEY = 'ssz:plus-hint:shown';
/** localStorage: when the learner last closed the line (epoch ms). */
export const CLOSED_KEY = 'ssz:plus-hint:closed-at';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The part of `Storage` this file uses — a test passes a plain object. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function shownIn(session: KeyValueStore): string[] {
  try {
    const raw = JSON.parse(session.getItem(SESSION_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Whether the result card of `attemptId` carries the line, and — when it is the first time for
 * this card — the note that it did. Call once per card (the caller keeps the answer).
 */
export function takePlusHint(
  attemptId: string,
  stores: { session: KeyValueStore; local: KeyValueStore },
  now: number,
  settings: PlusHintSettings = PLUS_HINT_SETTINGS,
): boolean {
  try {
    const closedAt = Number(stores.local.getItem(CLOSED_KEY));
    if (Number.isFinite(closedAt) && closedAt > 0 && now - closedAt < settings.quietDays * DAY_MS) {
      return false;
    }
    const shown = shownIn(stores.session);
    if (shown.includes(attemptId)) return true;
    if (shown.length >= settings.perSession) return false;
    stores.session.setItem(SESSION_KEY, JSON.stringify([...shown, attemptId]));
    return true;
  } catch {
    // A browser that refuses storage gets no line: quiet is the safe side.
    return false;
  }
}

/** The learner closed the line: away for `quietDays`. */
export function closePlusHint(local: KeyValueStore, now: number): void {
  try {
    local.setItem(CLOSED_KEY, String(now));
  } catch {
    /* nothing to keep it in; the session cap still holds */
  }
}
