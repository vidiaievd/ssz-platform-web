'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createBrowserRecorder,
  flatLevels,
  type Capture,
  type MicFailure,
  type RecorderPort,
} from '@/features/student/exercises/recorder';
import {
  AUTO_STOP_POLL_MS,
  createAutoStop,
  FRAME_TIMING,
} from '@/features/student/pronunciation-trainer/auto-stop';

/*
 * The microphone of a pronunciation session (plan 86, step 16.3; plan 91, П-24) — VoxOrd's
 * `useTakeRecorder`, in a browser.
 *
 * The stream is opened on the first «Record» and kept for the session's takes (one permission
 * prompt), released when the screen goes. While a take records, the meter's bars and whether
 * voice has been heard are read at the trainer's pace, and the reading trainer's automatic stop
 * (`createAutoStop`, with the frame's longer waits) ends the take by itself: voice, then quiet →
 * the take is handed over; no voice at all → it is thrown away unsent and the take limit is not
 * touched. The button still stops it by hand. A browser whose meter never moves is never called
 * silent (the auto-stop's own rule) — its take stops at the ceiling or by hand.
 */

export interface TakeRecorder {
  recording: boolean;
  /** Voice has been heard in the take recording now. */
  heard: boolean;
  /** The meter's bars. */
  levels: number[];
  mic: MicFailure | null;
  /** The last take had no voice in it and was thrown away. */
  silent: boolean;
  begin(): Promise<void>;
  end(): Promise<void>;
}

export interface UseTakeRecorderOptions {
  onCapture: (capture: Capture) => void | Promise<void>;
  /** For tests: a microphone that is not the browser's. */
  createPort?: () => RecorderPort;
  /** For tests: the clock of the automatic stop. */
  now?: () => number;
}

export function useTakeRecorder({
  onCapture,
  createPort = createBrowserRecorder,
  now = () => performance.now(),
}: UseTakeRecorderOptions): TakeRecorder {
  const [recording, setRecording] = useState(false);
  const [heard, setHeard] = useState(false);
  const [levels, setLevels] = useState<number[]>(flatLevels);
  const [mic, setMic] = useState<MicFailure | null>(null);
  const [silent, setSilent] = useState(false);
  const port = useRef<RecorderPort | null>(null);
  const busy = useRef(false);
  const hand = useRef(onCapture);
  const clock = useRef(now);
  const make = useRef(createPort);
  useEffect(() => {
    hand.current = onCapture;
    clock.current = now;
    make.current = createPort;
  });

  useEffect(
    () => () => {
      port.current?.cancel();
      port.current?.close();
      port.current = null;
    },
    [],
  );

  const begin = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setMic(null);
    setSilent(false);
    try {
      port.current ??= make.current();
      const opened = await port.current.open();
      if (opened !== 'ok') {
        port.current.close();
        port.current = null;
        setMic(opened);
        return;
      }
      port.current.start();
      setHeard(false);
      setLevels(flatLevels());
      setRecording(true);
    } finally {
      busy.current = false;
    }
  }, []);

  const end = useCallback(async () => {
    const active = port.current;
    if (active === null || busy.current) return;
    busy.current = true;
    try {
      setRecording(false);
      setLevels(flatLevels());
      const capture = await active.stop();
      if (capture !== null) await hand.current(capture);
    } finally {
      busy.current = false;
    }
  }, []);

  /** No voice: nothing is sent. */
  const giveUp = useCallback(() => {
    if (busy.current) return;
    port.current?.cancel();
    setRecording(false);
    setLevels(flatLevels());
    setSilent(true);
  }, []);

  const auto = useRef({ end, giveUp });
  useEffect(() => {
    auto.current = { end, giveUp };
  });

  useEffect(() => {
    if (!recording) return;
    const judge = createAutoStop(FRAME_TIMING);
    const began = clock.current();
    const timer = setInterval(() => {
      const active = port.current;
      if (active === null) return;
      const bars = active.levels();
      setLevels(bars);
      const verdict = judge.feed(Math.max(0, ...bars), clock.current() - began);
      setHeard(judge.heard());
      if (verdict === 'go') return;
      clearInterval(timer);
      if (verdict === 'stop') void auto.current.end();
      else auto.current.giveUp();
    }, AUTO_STOP_POLL_MS);
    return () => clearInterval(timer);
  }, [recording]);

  return { recording, heard, levels, mic, silent, begin, end };
}
