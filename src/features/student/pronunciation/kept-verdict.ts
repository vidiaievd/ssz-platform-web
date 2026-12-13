import type { SoundSession, TakeResult } from './types';

/**
 * The verdict of the last take, kept in this browser until the learner presses «Next» (plan 91,
 * 1.8-103). The engine moves the session on as soon as a take is heard, so a learner who left on
 * the verdict came back to the next step and never saw how that take went. Shown again only when
 * the session has not moved since — same attempt, same take index — so it is never stale.
 */
const KEY = 'ssz:sound-session:verdict';

interface Kept {
  attemptId: string;
  take: TakeResult;
  heardOn: SoundSession | null;
}

export function keepVerdict(take: TakeResult, heardOn: SoundSession | null): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ attemptId: take.session.attemptId, take, heardOn } satisfies Kept));
  } catch {
    // No storage (private mode, quota): coming back opens on the next step, as before.
  }
}

export function dropVerdict(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to drop.
  }
}

/** The kept verdict of this session when nothing was said since; anything else is dropped. */
export function keptVerdict(session: Pick<SoundSession, 'attemptId' | 'takeIndex'>): Omit<Kept, 'attemptId'> | null {
  let kept: Partial<Kept> | null;
  try {
    kept = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Kept> | null;
  } catch {
    kept = null;
  }
  const take = kept?.take;
  if (
    !kept ||
    kept.attemptId !== session.attemptId ||
    !take ||
    typeof take !== 'object' ||
    take.session?.attemptId !== session.attemptId ||
    take.session.takeIndex !== session.takeIndex
  ) {
    if (kept) dropVerdict();
    return null;
  }
  return { take, heardOn: kept.heardOn ?? null };
}
