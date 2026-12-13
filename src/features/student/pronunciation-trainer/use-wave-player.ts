'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * One player for the trainer's two waves (platform plan 95, П-8 item 5, Q9; web step 12).
 *
 * The browser reports `currentTime` as often as it is asked, so the cursor is read on every
 * animation frame — smooth without the phone's interpolation. A try is played only over the
 * stretch where the word is (`fromMs`–`toMs`), the cursor counted from its start, so it runs on
 * the same grid as the wave drawn. One wave sounds at a time; a second play stops the first.
 */

export interface WaveClip {
  /** Which wave — `reference` or `try`. */
  key: string;
  url: string;
  fromMs?: number;
  toMs?: number;
  /** 1, or 0.75 for «Slower». */
  speed: number;
  /** The stretch played to its end (not stopped, not replaced) — the next one may follow. */
  onEnd?: () => void;
}

export interface WavePlayerDeps {
  createAudio?: () => HTMLAudioElement;
  frame?: (cb: () => void) => number;
  cancelFrame?: (id: number) => void;
}

export interface WavePlayer {
  /** The wave sounding now. */
  key: string | null;
  /** Waiting for the first sound of it. */
  loading: boolean;
  /** Ms into the wave, on its own clock (a try's from its `fromMs`). */
  position: number;
  play: (clip: WaveClip) => void;
  stop: () => void;
}

export function useWavePlayer({
  createAudio = () => new Audio(),
  frame = (cb) => requestAnimationFrame(cb),
  cancelFrame = (id) => cancelAnimationFrame(id),
}: WavePlayerDeps = {}): WavePlayer {
  const [key, setKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const tick = useRef<number | null>(null);
  /** Bumped on every play and stop, so a late `play()` promise of an old clip does nothing. */
  const turn = useRef(0);
  // Taken once: the browser's audio and frames do not change under a mounted player.
  const [deps] = useState(() => ({ createAudio, frame, cancelFrame }));

  const halt = useCallback(() => {
    turn.current += 1;
    if (tick.current !== null) deps.cancelFrame(tick.current);
    tick.current = null;
    audio.current?.pause();
  }, [deps]);

  const stop = useCallback(() => {
    halt();
    setKey(null);
    setLoading(false);
    setPosition(0);
  }, [halt]);

  const play = useCallback(
    (clip: WaveClip) => {
      halt();
      const mine = turn.current;
      const el = (audio.current ??= deps.createAudio());
      const fromMs = clip.fromMs ?? 0;
      if (el.src !== clip.url) el.src = clip.url;
      // A new source resets the rate to the default one: set both.
      el.defaultPlaybackRate = clip.speed;
      el.playbackRate = clip.speed;
      el.currentTime = fromMs / 1000;
      setKey(clip.key);
      setPosition(0);
      setLoading(true);

      const step = () => {
        if (turn.current !== mine) return;
        const at = el.currentTime * 1000;
        if (el.ended || (clip.toMs !== undefined && at >= clip.toMs)) {
          stop();
          clip.onEnd?.();
          return;
        }
        setPosition(Math.max(0, at - fromMs));
        tick.current = deps.frame(step);
      };

      el.play().then(
        () => {
          if (turn.current !== mine) return;
          setLoading(false);
          tick.current = deps.frame(step);
        },
        () => {
          if (turn.current === mine) stop();
        },
      );
    },
    [deps, halt, stop],
  );

  useEffect(
    () => () => {
      halt();
      if (audio.current !== null) {
        audio.current.removeAttribute('src');
        audio.current.load();
        audio.current = null;
      }
    },
    [halt],
  );

  return { key, loading, position, play, stop };
}
