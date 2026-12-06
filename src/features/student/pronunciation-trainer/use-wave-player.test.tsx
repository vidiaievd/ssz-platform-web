import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useWavePlayer } from './use-wave-player';

function setup() {
  const el = {
    src: '',
    currentTime: 0,
    playbackRate: 1,
    defaultPlaybackRate: 1,
    ended: false,
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn(),
  };
  const frames: Array<() => void> = [];
  const hook = renderHook(() =>
    useWavePlayer({
      createAudio: () => el as unknown as HTMLAudioElement,
      frame: (cb) => frames.push(cb),
      cancelFrame: () => {},
    }),
  );
  const nextFrame = () => act(() => frames.shift()?.());
  return { el, hook, nextFrame };
}

describe('useWavePlayer (plan 95, step 12)', () => {
  it('runs the cursor from the stretch’s start and stops at its end', async () => {
    const { el, hook, nextFrame } = setup();
    await act(async () =>
      hook.result.current.play({ key: 'try', url: 'blob:x', fromMs: 300, toMs: 900, speed: 0.75 }),
    );

    expect(el.currentTime).toBeCloseTo(0.3);
    expect(el.playbackRate).toBe(0.75);
    expect(hook.result.current.key).toBe('try');

    el.currentTime = 0.5;
    nextFrame();
    expect(hook.result.current.position).toBeCloseTo(200);

    el.currentTime = 0.95;
    nextFrame();
    expect(hook.result.current.key).toBeNull();
    expect(el.pause).toHaveBeenCalled();
  });

  it('stops when the browser refuses to play', async () => {
    const { el, hook } = setup();
    el.play.mockReturnValueOnce(Promise.reject(new Error('NotAllowedError')));
    await act(async () => hook.result.current.play({ key: 'reference', url: 'u', speed: 1 }));
    expect(hook.result.current.key).toBeNull();
  });

  it('says when a stretch played to its end, not when it was stopped (plan 91, П-24)', async () => {
    const { el, hook, nextFrame } = setup();
    const onEnd = vi.fn();
    await act(async () =>
      hook.result.current.play({
        key: 'try',
        url: 'blob:x',
        fromMs: 300,
        toMs: 500,
        speed: 1,
        onEnd,
      }),
    );
    el.currentTime = 0.51;
    nextFrame();
    expect(onEnd).toHaveBeenCalledTimes(1);

    const stopped = vi.fn();
    await act(async () =>
      hook.result.current.play({ key: 'reference', url: 'u', speed: 1, onEnd: stopped }),
    );
    act(() => hook.result.current.stop());
    nextFrame();
    expect(stopped).not.toHaveBeenCalled();
  });
});
