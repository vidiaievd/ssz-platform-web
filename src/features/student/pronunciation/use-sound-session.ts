'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';

import type { Capture } from '@/features/student/exercises/recorder';
import { uploadRecording, waitUntilProcessed } from '@/features/media/lib/upload';
import { useMounted } from '@/hooks/use-mounted';

import { dropVerdict, keepVerdict, keptVerdict } from './kept-verdict';
import { clearSessionOpen, hasOpenSession, markSessionOpen } from './open-session-mark';
import { soundSessionApi, type Refusal, type SoundSessionApi } from './session-api';
import { takeWord } from './take-word';
import type {
  ReferenceClip,
  SessionBudget,
  SessionResult,
  SoundInstruction,
  SoundSession,
  TakeResult,
} from './types';

/**
 * Where the learner is in a session. The engine holds the truth (the step, the takes, the
 * ratings); this only walks its answers: start → look at the step → say it → see the verdict →
 * next step … → hand in.
 *
 *  idle        nothing begun
 *  starting    asking for a session
 *  refused     the door said no (`refusal.code`: SESSION_LIMIT, POOL_EMPTY, NOT_AVAILABLE, …)
 *  step        a step to say, with its clips and the base's instruction
 *  sending     a take is on its way and being heard
 *  verdict     the last take's answer is on screen; `next()` moves on
 *  ending      the session is over (done, or stopped by the payer); `finish()` hands it in
 *  submitting  the hand-in is on its way
 *  result      handed in; the ratings are in `result`
 *  broken      something is not right; `reload()` asks the engine where we are
 */
export type SoundSessionPhase =
  | 'idle'
  | 'starting'
  | 'refused'
  | 'step'
  | 'sending'
  | 'verdict'
  | 'ending'
  | 'submitting'
  | 'result'
  | 'broken';

/**
 * The learner's take in this page, kept until «Next» (plan 91, П-24): a `blob:` link to play, its
 * loudness (media-service's peaks once processed, else the recorder's envelope) and the word the
 * take was judged on. A verdict brought back after leaving (1.8-103) has none.
 */
export interface TakeRecording {
  url: string;
  totalMs: number;
  peaks: number[];
  word: string | null;
}

/** What media-service says of a processed upload, as far as the waves need it. */
interface SettledAsset {
  peaks?: number[] | null;
  durationMs?: number | null;
}

/** Why a take was not heard, as the screen says it. */
export type TakeNotice = 'uploadFailed' | 'notReady' | 'inaudible' | 'tryAgain' | 'stale';

export interface SoundSessionState {
  phase: SoundSessionPhase;
  session: SoundSession | null;
  budget: SessionBudget | null;
  clips: ReferenceClip[];
  instruction: SoundInstruction | null;
  /** The take the verdict screen is about. */
  take: TakeResult | null;
  /** The session as it was when that take was said: the verdict counts the step it is about. */
  heardOn: SoundSession | null;
  /** The recording of that take, when it was made on this page. */
  recording: TakeRecording | null;
  /** A take that did not count; the same step is still in front of the learner. */
  notice: TakeNotice | null;
  refusal: Refusal | null;
  result: SessionResult | null;
  /**
   * «One more session» from the result (1.8-102): the door is asked at once, and a refusal stays
   * on the result instead of opening the start screen.
   */
  againStatus: { state: 'starting' } | { state: 'refused'; refusal: Refusal } | null;
}

const INITIAL: SoundSessionState = {
  phase: 'idle',
  session: null,
  budget: null,
  clips: [],
  instruction: null,
  take: null,
  heardOn: null,
  recording: null,
  notice: null,
  refusal: null,
  result: null,
  againStatus: null,
};

function extensionOf(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

const NOTICE_OF: Record<string, TakeNotice> = {
  recording_not_ready: 'notReady',
  recording_inaudible: 'inaudible',
};

export interface UseSoundSessionOptions {
  language: string;
  api?: SoundSessionApi;
  /** Uploads a take as a recording of the attempt; returns its asset id. */
  upload?: (input: { capture: Capture; attemptId: string; filename: string }) => Promise<{ assetId: string }>;
  /** Waits until media-service has made the take's speech variant; never throws. */
  settle?: (assetId: string) => Promise<SettledAsset | null | void>;
  /** For tests: a `blob:` link to a take. */
  objectUrl?: (blob: Blob) => string;
}

/** A `blob:` link to a take; none where the browser cannot make one. */
function blobUrl(blob: Blob): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '';
}

/** The take as the verdict draws it: the server's peaks when they came, else the recorder's own. */
function recordingOf(
  capture: Capture,
  url: string,
  settled: SettledAsset | null | void,
  word: string | null,
): TakeRecording {
  const peaks = settled?.peaks;
  const durationMs = settled?.durationMs;
  const server = peaks !== undefined && peaks !== null && peaks.length > 0 && !!durationMs;
  const seconds = Number.isFinite(capture.seconds) ? capture.seconds : 0;
  return {
    url,
    totalMs: server ? durationMs! : seconds * 1000,
    peaks: server ? peaks! : capture.envelope,
    word,
  };
}

export function useSoundSession({
  language,
  api = soundSessionApi,
  upload,
  settle = waitUntilProcessed,
  objectUrl = blobUrl,
}: UseSoundSessionOptions) {
  const locale = useLocale();
  const [state, setState] = useState<SoundSessionState>(INITIAL);
  const busy = useRef(false);
  /** `blob:` links made for takes; the page lets them go when it leaves. */
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      if (typeof URL.revokeObjectURL === 'function') {
        for (const url of urls.current) URL.revokeObjectURL(url);
      }
      urls.current = [];
    },
    [],
  );
  /** This browser left a session open: «start» will resume it (read after mount — no storage on the server). */
  const resumable = useMounted() && hasOpenSession();

  const patch = useCallback((p: Partial<SoundSessionState>) => setState((s) => ({ ...s, ...p })), []);

  /** Fetch the step's clips and instruction; the session in hand is already known. */
  const showStep = useCallback(
    async (attemptId: string, extra: Partial<SoundSessionState> = {}) => {
      const items = await api.items(attemptId, locale);
      if (!items.ok) {
        patch({ phase: 'broken', refusal: items.refusal, ...extra });
        return;
      }
      const { session, clips, instruction } = items.data;
      patch({
        session,
        clips,
        instruction,
        phase: session.phase === 'done' ? 'ending' : 'step',
        ...extra,
      });
    },
    [api, locale, patch],
  );

  /**
   * A session the door let in: back on a kept verdict, at its end, or on its step. What the last
   * session left on screen (its result) stays until the new one can be drawn.
   */
  const enter = useCallback(
    async (session: SoundSession, budget: SessionBudget | null) => {
      const fresh: Partial<SoundSessionState> = {
        result: null,
        againStatus: null,
        take: null,
        heardOn: null,
        recording: null,
        notice: null,
        refusal: null,
      };
      patch({ session, budget });
      markSessionOpen(session.attemptId, session.expiresAt);
      // Left on a verdict (1.8-103): open on it again; «Next» goes on from there.
      const kept = keptVerdict(session);
      if (kept !== null) {
        patch({ ...fresh, phase: 'verdict', take: { ...kept.take, session }, heardOn: kept.heardOn });
        return;
      }
      if (session.phase === 'done') {
        patch({ ...fresh, phase: 'ending' });
        return;
      }
      await showStep(session.attemptId, { ...fresh, budget });
    },
    [patch, showStep],
  );

  /** Begin a session (or pick up the open one); `atomId` — the learner chose a sound. */
  const start = useCallback(
    async (atomId?: string) => {
      if (busy.current) return;
      busy.current = true;
      setState({ ...INITIAL, phase: 'starting' });
      try {
        const res = await api.start(language, atomId);
        if (!res.ok) {
          patch({ phase: 'refused', refusal: res.refusal });
          return;
        }
        await enter(res.data.session, res.data.budget);
      } finally {
        busy.current = false;
      }
    },
    [api, enter, language, patch],
  );

  /**
   * «One more session» on the result (1.8-102): straight into the next session, no start screen;
   * a refusal (the day's limit, the pool) stays on the result.
   */
  const again = useCallback(
    async (atomId?: string) => {
      if (busy.current || state.phase !== 'result') return;
      busy.current = true;
      patch({ againStatus: { state: 'starting' } });
      try {
        const res = await api.start(language, atomId);
        if (!res.ok) {
          patch({ againStatus: { state: 'refused', refusal: res.refusal } });
          return;
        }
        await enter(res.data.session, res.data.budget);
      } finally {
        busy.current = false;
      }
    },
    [api, enter, language, patch, state.phase],
  );

  /** Say the step: upload the take, have it heard, show the verdict. */
  const sendTake = useCallback(
    async (capture: Capture) => {
      const session = state.session;
      if (busy.current || session === null || state.phase !== 'step') return;
      busy.current = true;
      patch({ phase: 'sending', notice: null });
      try {
        let assetId: string;
        try {
          const doUpload =
            upload ??
            ((input) =>
              uploadRecording({
                blob: input.capture.blob,
                mimeType: input.capture.mimeType,
                attemptId: input.attemptId,
                filename: input.filename,
              }));
          ({ assetId } = await doUpload({
            capture,
            attemptId: session.attemptId,
            filename: `take-${session.takeIndex}.${extensionOf(capture.mimeType)}`,
          }));
        } catch {
          patch({ phase: 'step', notice: 'uploadFailed' });
          return;
        }
        // Heard before media-service has made its speech variant, a take comes back «not ready»
        // and the learner says it again for nothing (plan 91, 1.8-35).
        const settled = await settle(assetId);

        const res = await api.take(session.attemptId, {
          recordingAssetId: assetId,
          takeIndex: session.takeIndex,
          explanationLanguage: locale,
        });
        // The take is a try, not a work: the engine deletes it once heard; a failed delete costs only storage.
        void fetch(`/api/media/assets/${assetId}`, { method: 'DELETE' }).catch(() => undefined);

        if (!res.ok) {
          const { status, code } = res.refusal;
          if (status === 409 && code === 'STALE_TAKE') {
            // Another tab (or a double send) moved the session: look again, say nothing is lost.
            await showStep(session.attemptId, { notice: 'stale' });
          } else if (status === 409 || status === 404) {
            patch({ phase: 'broken', refusal: res.refusal });
          } else {
            patch({ phase: 'step', notice: 'tryAgain', refusal: res.refusal });
          }
          return;
        }

        const take = res.data;
        if (take.outcome === 'retry') {
          patch({
            session: take.session,
            phase: 'step',
            notice: NOTICE_OF[take.reason ?? ''] ?? 'tryAgain',
          });
          return;
        }
        keepVerdict(take, session);
        const url = objectUrl(capture.blob);
        if (url !== '') urls.current.push(url);
        patch({
          session: take.session,
          take,
          heardOn: session,
          recording: url === '' ? null : recordingOf(capture, url, settled, takeWord(session.step)),
          phase: 'verdict',
          // `stopped`: the payer cannot go on; what was measured is handed in from the verdict screen.
        });
      } finally {
        busy.current = false;
      }
    },
    [api, locale, objectUrl, patch, settle, showStep, state.phase, state.session, upload],
  );

  /** From the verdict to the next step, or to the end. */
  const next = useCallback(async () => {
    const session = state.session;
    if (busy.current || session === null || state.phase !== 'verdict') return;
    dropVerdict();
    if (session.phase === 'done' || state.take?.outcome === 'stopped') {
      patch({ phase: 'ending', take: null, heardOn: null, recording: null });
      return;
    }
    busy.current = true;
    try {
      await showStep(session.attemptId, { take: null, heardOn: null, recording: null });
    } finally {
      busy.current = false;
    }
  }, [patch, showStep, state.phase, state.session, state.take]);

  /** Hand the session in: the ratings reach the learner's cards. */
  const finish = useCallback(async () => {
    const session = state.session;
    if (busy.current || session === null || state.phase !== 'ending') return;
    busy.current = true;
    patch({ phase: 'submitting' });
    try {
      const res = await api.submit(session.attemptId, locale);
      if (!res.ok) {
        // 409: already handed in elsewhere — nothing more to do for this session.
        if (res.refusal.status === 409) clearSessionOpen();
        patch({ phase: 'ending', refusal: res.refusal });
        return;
      }
      clearSessionOpen();
      dropVerdict();
      patch({ phase: 'result', result: res.data, refusal: null });
    } finally {
      busy.current = false;
    }
  }, [api, locale, patch, state.phase, state.session]);

  /** After a fault: ask the engine where the session stands. */
  const reload = useCallback(async () => {
    const session = state.session;
    if (busy.current || session === null) return;
    busy.current = true;
    try {
      await showStep(session.attemptId, { refusal: null });
    } finally {
      busy.current = false;
    }
  }, [showStep, state.session]);

  const reset = useCallback(() => setState(INITIAL), []);

  return { ...state, resumable, start, again, sendTake, next, finish, reload, reset };
}
