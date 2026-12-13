// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Capture } from '@/features/student/exercises/recorder';

import type { SoundSessionApi } from './session-api';
import type { SessionItems, SoundSession, TakeResult } from './types';
import { useSoundSession } from './use-sound-session';

vi.mock('next-intl', () => ({ useLocale: () => 'ru' }));

const STEP = {
  phase: 'drill',
  atomId: 'nb:kj',
  family: 'kj',
  elementIndex: 0,
  element: { kind: 'word', word: 'kino' },
  say: 'kino',
  sentence: 'Nå sier jeg kino igjen.',
  framed: true,
  fails: 0,
} as const;

const session = (over: Partial<SoundSession> = {}): SoundSession => ({
  attemptId: 'a1',
  resumed: false,
  expiresAt: '2099-01-01T00:00:00.000Z',
  language: 'nb',
  basis: 'chosen',
  phase: 'drill',
  doneReason: null,
  takes: 0,
  maxTakes: 10,
  takeIndex: 0,
  sounds: [],
  diagnostic: null,
  step: STEP,
  ...over,
});

const items = (s: SoundSession): SessionItems => ({ session: s, clips: [], instruction: null });
const take = (over: Partial<TakeResult>): TakeResult => ({
  outcome: 'judged',
  reason: null,
  verdict: { measured: true, passed: true, key: null, unmeasured: null },
  feedback: null,
  envelope: null,
  toneme: null,
  events: [],
  session: session({ takeIndex: 1, takes: 1 }),
  ...over,
});

const refusal = (status: number, code: string | null = null, takeIndex: number | null = null) => ({
  ok: false as const,
  refusal: { status, code, retryAfterMs: null, takeIndex },
});

const capture: Capture = { blob: new Blob(['x']), mimeType: 'audio/webm', seconds: 1, envelope: [] };

let api: { [K in keyof SoundSessionApi]: ReturnType<typeof vi.fn> };
const upload = vi.fn(async () => ({ assetId: 'r1' }));
const settle = vi.fn(async () => null);

function setup() {
  return renderHook(() =>
    useSoundSession({
      language: 'nb',
      api: api as unknown as SoundSessionApi,
      upload,
      settle,
      objectUrl: () => 'blob:take',
    }),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
  upload.mockClear();
  settle.mockClear();
  api = { start: vi.fn(), items: vi.fn(), take: vi.fn(), wordReference: vi.fn(), submit: vi.fn() };
  api.start.mockResolvedValue({ ok: true, data: { session: session(), budget: null } });
  api.items.mockResolvedValue({ ok: true, data: items(session()) });
});

describe('useSoundSession', () => {
  it('start lands on the first step', async () => {
    const { result } = setup();
    await act(() => result.current.start('nb:kj'));
    expect(api.start).toHaveBeenCalledWith('nb', 'nb:kj');
    expect(api.items).toHaveBeenCalledWith('a1', 'ru');
    expect(result.current.phase).toBe('step');
  });

  it('a refused door is shown with the engine’s code', async () => {
    api.start.mockResolvedValue(refusal(422, 'SESSION_LIMIT'));
    const { result } = setup();
    await act(() => result.current.start());
    expect(result.current.phase).toBe('refused');
    expect(result.current.refusal?.code).toBe('SESSION_LIMIT');
  });

  it('a take sends the session’s take index and shows the verdict, then next loads the step', async () => {
    const { result } = setup();
    await act(() => result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({}) });
    await act(() => result.current.sendTake(capture));
    expect(api.take).toHaveBeenCalledWith('a1', { recordingAssetId: 'r1', takeIndex: 0, explanationLanguage: 'ru' });
    expect(result.current.phase).toBe('verdict');
    // The verdict is about the step the take was said on, not the next one (1.8-40).
    expect(result.current.heardOn?.takeIndex).toBe(0);
    api.items.mockResolvedValue({ ok: true, data: items(session({ takeIndex: 1 })) });
    await act(() => result.current.next());
    expect(result.current.phase).toBe('step');
    expect(result.current.take).toBeNull();
    expect(result.current.heardOn).toBeNull();
  });

  it('left on a verdict, comes back to it — and only while the session has not moved (1.8-103)', async () => {
    const first = setup();
    await act(() => first.result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({ events: [{ kind: 'element_passed', atomId: 'nb:kj' }] }) });
    await act(() => first.result.current.sendTake(capture));
    first.unmount();

    // The engine resumes the session one take further on: the verdict of that take is shown again.
    api.start.mockResolvedValue({ ok: true, data: { session: session({ takeIndex: 1, takes: 1, resumed: true }), budget: null } });
    api.items.mockClear();
    const again = setup();
    await act(() => again.result.current.start());
    expect(again.result.current.phase).toBe('verdict');
    expect(again.result.current.take?.events).toEqual([{ kind: 'element_passed', atomId: 'nb:kj' }]);
    expect(again.result.current.heardOn?.takeIndex).toBe(0);
    expect(api.items).not.toHaveBeenCalled();

    // «Next» forgets it: the next visit opens on the step.
    api.items.mockResolvedValue({ ok: true, data: items(session({ takeIndex: 1 })) });
    await act(() => again.result.current.next());
    expect(again.result.current.phase).toBe('step');
    again.unmount();
    const third = setup();
    await act(() => third.result.current.start());
    expect(third.result.current.phase).toBe('step');
  });

  it('a kept verdict of a session that moved on elsewhere is not shown', async () => {
    const first = setup();
    await act(() => first.result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({}) });
    await act(() => first.result.current.sendTake(capture));
    first.unmount();
    // Another device said two more takes since.
    api.start.mockResolvedValue({ ok: true, data: { session: session({ takeIndex: 3, takes: 3, resumed: true }), budget: null } });
    const again = setup();
    await act(() => again.result.current.start());
    expect(again.result.current.phase).toBe('step');
    expect(window.localStorage.getItem('ssz:sound-session:verdict')).toBeNull();
  });

  it('a take is heard only after media-service has processed it (1.8-35)', async () => {
    const order: string[] = [];
    settle.mockImplementationOnce(async () => {
      order.push('settle');
      return null;
    });
    api.take.mockImplementationOnce(async () => {
      order.push('take');
      return { ok: true, data: take({}) };
    });
    const { result } = setup();
    await act(() => result.current.start());
    await act(() => result.current.sendTake(capture));
    expect(settle).toHaveBeenCalledWith('r1');
    expect(order).toEqual(['settle', 'take']);
  });

  it('a retry is not a take: the same step stays, with a notice', async () => {
    const { result } = setup();
    await act(() => result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({ outcome: 'retry', reason: 'recording_inaudible', verdict: null }) });
    await act(() => result.current.sendTake(capture));
    expect(result.current.phase).toBe('step');
    expect(result.current.notice).toBe('inaudible');
  });

  it('a stale take reloads the step instead of failing', async () => {
    const { result } = setup();
    await act(() => result.current.start());
    api.take.mockResolvedValue(refusal(409, 'STALE_TAKE', 3));
    api.items.mockResolvedValue({ ok: true, data: items(session({ takeIndex: 3 })) });
    await act(() => result.current.sendTake(capture));
    expect(result.current.phase).toBe('step');
    expect(result.current.notice).toBe('stale');
    expect(result.current.session?.takeIndex).toBe(3);
  });

  it('a failed upload costs no take', async () => {
    upload.mockRejectedValueOnce(new Error('net'));
    const { result } = setup();
    await act(() => result.current.start());
    await act(() => result.current.sendTake(capture));
    expect(api.take).not.toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
    expect(result.current.notice).toBe('uploadFailed');
    expect(result.current.phase).toBe('step');
  });

  it('a stopped session goes from the verdict to the hand-in', async () => {
    const { result } = setup();
    await act(() => result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({ outcome: 'stopped', reason: 'pool_empty' }) });
    await act(() => result.current.sendTake(capture));
    await act(() => result.current.next());
    expect(result.current.phase).toBe('ending');
    api.submit.mockResolvedValue({
      ok: true,
      data: { score: 100, doneReason: 'pool_empty', sounds: [], diagnosticWeak: [], flagged: [] },
    });
    await act(() => result.current.finish());
    expect(api.submit).toHaveBeenCalledWith('a1', 'ru');
    expect(result.current.phase).toBe('result');
    // Handed in: nothing left to continue after a reload (1.8-38).
    expect(window.localStorage.getItem('ssz:sound-session:open')).toBeNull();
    expect(result.current.resumable).toBe(false);
  });

  it('a session that is already done opens at the hand-in', async () => {
    api.start.mockResolvedValue({
      ok: true,
      data: { session: session({ phase: 'done', doneReason: 'finished', step: null }), budget: null },
    });
    const { result } = setup();
    await act(() => result.current.start());
    expect(result.current.phase).toBe('ending');
    expect(api.items).not.toHaveBeenCalled();
  });

  it('keeps the take for the verdict until «Next», with the server’s peaks and the step’s word (plan 91, П-24)', async () => {
    settle.mockImplementationOnce(async () => ({ peaks: [0.2, 0.9], durationMs: 2400 }) as never);
    const { result } = setup();
    await act(() => result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({}) });
    await act(() => result.current.sendTake({ ...capture, envelope: [0.5] }));
    expect(result.current.recording).toEqual({ url: 'blob:take', totalMs: 2400, peaks: [0.2, 0.9], word: 'kino' });
    await act(() => result.current.next());
    expect(result.current.recording).toBeNull();
  });

  it('falls back to the recorder’s envelope when media-service gave no peaks', async () => {
    const { result } = setup();
    await act(() => result.current.start());
    api.take.mockResolvedValue({ ok: true, data: take({}) });
    await act(() => result.current.sendTake({ ...capture, seconds: 2.5, envelope: [0.5, 0.1] }));
    expect(result.current.recording).toMatchObject({ totalMs: 2500, peaks: [0.5, 0.1] });
  });

  it('«one more session» goes straight to the new step; a refusal stays on the result (plan 91, 1.8-102)', async () => {
    api.start.mockResolvedValue({
      ok: true,
      data: { session: session({ phase: 'done', doneReason: 'finished', step: null }), budget: null },
    });
    api.submit.mockResolvedValue({
      ok: true,
      data: { score: 90, doneReason: 'finished', sounds: [], diagnosticWeak: [], flagged: [] },
    });
    const { result } = setup();
    await act(() => result.current.start());
    await act(() => result.current.finish());
    expect(result.current.phase).toBe('result');

    api.start.mockResolvedValueOnce(refusal(422, 'SESSION_LIMIT'));
    await act(() => result.current.again('nb:kj'));
    expect(api.start).toHaveBeenLastCalledWith('nb', 'nb:kj');
    expect(result.current.phase).toBe('result');
    expect(result.current.result).not.toBeNull();
    expect(result.current.againStatus).toMatchObject({ state: 'refused', refusal: { code: 'SESSION_LIMIT' } });

    api.start.mockResolvedValueOnce({ ok: true, data: { session: session({ attemptId: 'a2' }), budget: null } });
    api.items.mockResolvedValue({ ok: true, data: items(session({ attemptId: 'a2' })) });
    await act(() => result.current.again());
    expect(result.current.phase).toBe('step');
    expect(result.current.result).toBeNull();
    expect(result.current.againStatus).toBeNull();
    expect(api.items).toHaveBeenLastCalledWith('a2', 'ru');
  });
});
