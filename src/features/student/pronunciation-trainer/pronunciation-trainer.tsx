'use client';

import { ArrowLeft, ArrowRight, Mic, Pause, Play, Square, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { TheoryButton, teachesTheory } from '@/features/pronunciation-theory';
import type { RecorderPort } from '@/features/student/exercises/recorder';
import { PrecheckPanel, type PrecheckResult } from '@/features/student/precheck';
import type { SentenceAnswer } from '@/features/student/prosody';
import { tokenize } from '@/lib/shared-kernel/text/words';
import { cn } from '@/lib/utils';

import {
  fetchTrainerReference,
  fetchTrainerWords,
  sayWord as defaultSayWord,
  type TrainerReference,
  type TrainerWord,
  type TrainerWords,
} from './api';
import { AUTO_STOP_POLL_MS, createAutoStop, createBackgroundEar } from './auto-stop';
import type { WaveTrack } from './dual-wave';
import { WordView } from './word-view';
import { useWavePlayer, type WavePlayerDeps } from './use-wave-player';
import {
  heardWord,
  referenceMarks,
  sharedScaleMs,
  slicePeaks,
  unclear,
  type HeardWord,
} from './waves';

/*
 * The pronunciation trainer of a reading (platform plan 95, П-8; web phase 3, step 12) — the
 * phone's `PronunciationTrainer` on the web.
 *
 * A screen of its own over the runner: a full-screen dialog, so the takes and the draft of the
 * hand-in stay as they are underneath. One word at a time: «Listen» plays the word alone by
 * Azure Finn, «Say it» records a try, which goes up as a recording of the attempt, is heard
 * through `sentence-checks` with the word as the sentence and deleted at once — never handed in.
 * The two waves are drawn on one grid; a click on either plays it with the cursor running along.
 *
 * «Say it» stops by itself once the word is said and the room is quiet again (step 13a, thresholds
 * in `auto-stop.ts`); a try with no voice is thrown away unsent. The button still stops by hand.
 *
 * The weak words come first (the server's last review); a try heard as unclear here marks the
 * word too, since the server keeps no tries. The browser's own HTTP cache keeps a fetched clip;
 * the phone's offline store has no web counterpart (plan 95, step 10 is the phone's).
 */

/** «Slower» (Q9): the reference and the try both. */
type Speed = 1 | 0.75;

/** The last try of a word: the browser's copy and what came of it. */
interface Try {
  url: string;
  /** The whole recording, ms. */
  totalMs: number;
  /** Loudness over the whole recording: the server's peaks, else the recorder's envelope. */
  peaks: number[];
  heard: HeardWord | null;
  answer: SentenceAnswer;
}

type RefState =
  | { state: 'loading' }
  | { state: 'ready'; reference: TrainerReference }
  | { state: 'failed' };

type Load = { state: 'loading' } | { state: 'ready'; data: TrainerWords } | { state: 'failed' };

type Phase = 'idle' | 'rec' | 'checking';

export interface PronunciationTrainerProps {
  exerciseId: string;
  attemptId: string;
  /** Every passage of the exercise — the words are shown as written there. */
  prompts: readonly { id: string; text: string }[];
  /** A fresh microphone; the session's own recorder is not shared. */
  createPort: () => RecorderPort;
  /** The learner's own plan pays for the tries, not a school's (plan 91, 1.8-25). */
  ownPlan?: boolean;
  onClose: () => void;
  /** For tests. */
  sayWord?: typeof defaultSayWord;
  player?: WavePlayerDeps;
}

const wordKey = (w: TrainerWord) => `${w.itemId}:${w.word}`;

export function PronunciationTrainer({
  exerciseId,
  attemptId,
  prompts,
  createPort,
  ownPlan = false,
  onClose,
  sayWord = defaultSayWord,
  player: playerDeps,
}: PronunciationTrainerProps) {
  const t = useTranslations('ExerciseRunner.readAloud.trainer');
  const locale = useLocale();

  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [index, setIndex] = useState(0);
  const [refs, setRefs] = useState<Record<string, RefState>>({});
  const [tries, setTries] = useState<Record<string, Try>>({});
  /** Words a try of this visit heard as unclear — the server keeps no tries (step 4). */
  const [weakHere, setWeakHere] = useState<ReadonlySet<string>>(() => new Set());
  const [phase, setPhase] = useState<Phase>('idle');
  const [micError, setMicError] = useState<'denied' | 'noDevice' | null>(null);
  /** The last try had no voice and was thrown away unsent (step 13a). */
  const [heardNothing, setHeardNothing] = useState(false);
  const [closed, setClosed] = useState(false);
  /** Words whose tries for today are spent (`attempt_limit`): a further try gets the same refusal. */
  const [spent, setSpent] = useState<ReadonlySet<string>>(() => new Set());
  const [speed, setSpeed] = useState<Speed>(1);
  const player = useWavePlayer(playerDeps);
  const port = useRef<RecorderPort | null>(null);
  /** The room between tries: the background the next try's voice is judged against (plan 91, Ф8). */
  const [ear] = useState(createBackgroundEar);
  const background = useRef<number[]>([]);
  const live = useRef(true);
  const urls = useRef<string[]>([]);
  /** A try is being finished — the automatic stop and the button must not both send it. */
  const stopping = useRef(false);
  /** The latest `finish` / `giveUp`, for the automatic stop's timer. */
  const onAuto = useRef<{ stop: () => void; silent: () => void }>({
    stop: () => {},
    silent: () => {},
  });

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      port.current?.cancel();
      port.current?.close();
      port.current = null;
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current = [];
    };
  }, []);

  /* ── The words ─────────────────────────────────────────────────────── */

  /** Sets state only once answered: the first load runs from an effect. */
  const fetchWords = useCallback(async () => {
    let next: Load;
    try {
      next = { state: 'ready', data: await fetchTrainerWords(exerciseId, attemptId) };
    } catch {
      next = { state: 'failed' };
    }
    if (live.current) setLoad(next);
  }, [attemptId, exerciseId]);

  useEffect(() => {
    void fetchWords();
  }, [fetchWords]);

  function retryWords() {
    setLoad({ state: 'loading' });
    void fetchWords();
  }

  const words = load.state === 'ready' ? load.data.words : [];
  const current = words[Math.min(index, Math.max(0, words.length - 1))];
  const currentKey = current ? wordKey(current) : null;

  /** The word as the passage writes it — «Oslo», not «oslo». */
  const written = useMemo(() => {
    if (!current) return '';
    const text = prompts.find((p) => p.id === current.itemId)?.text ?? '';
    return tokenize(text).find((tok) => tok.w.toLowerCase() === current.word)?.w ?? current.word;
  }, [current, prompts]);

  /* ── The reference ─────────────────────────────────────────────────── */

  /** Words whose reference was asked for on this visit — an unanswered one is still loading. */
  const asked = useRef(new Set<string>());

  /** Sets state only once answered: it runs from an effect when a word comes up. */
  const fetchReference = useCallback(
    async (word: TrainerWord) => {
      const key = wordKey(word);
      asked.current.add(key);
      let next: RefState;
      try {
        const reference = await fetchTrainerReference(
          exerciseId,
          attemptId,
          word.itemId,
          word.word,
        );
        next = { state: 'ready', reference };
      } catch {
        next = { state: 'failed' };
      }
      if (live.current) setRefs((all) => ({ ...all, [key]: next }));
    },
    [attemptId, exerciseId],
  );

  const refState = currentKey ? refs[currentKey] : undefined;
  useEffect(() => {
    if (!current || asked.current.has(wordKey(current))) return;
    void fetchReference(current);
  }, [current, fetchReference]);

  function retryReference(word: TrainerWord) {
    setRefs((all) => ({ ...all, [wordKey(word)]: { state: 'loading' } }));
    void fetchReference(word);
  }

  /* ── A try ─────────────────────────────────────────────────────────── */

  function go(to: number) {
    if (phase !== 'idle') return;
    player.stop();
    setIndex(to);
    setMicError(null);
    setHeardNothing(false);
  }

  async function begin() {
    if (!current || phase !== 'idle') return;
    player.stop();
    setMicError(null);
    setHeardNothing(false);
    port.current ??= createPort();
    const opened = await port.current.open();
    if (opened !== 'ok') {
      port.current.close();
      port.current = null;
      setMicError(opened);
      return;
    }
    background.current = ear.heard(performance.now());
    port.current.start();
    setPhase('rec');
  }

  /** No voice in the try: nothing to send, nothing to draw (step 13a). */
  function giveUp() {
    if (stopping.current) return;
    port.current?.cancel();
    setPhase('idle');
    setHeardNothing(true);
  }

  async function finish() {
    const active = port.current;
    const word = current;
    if (active === null || !word || stopping.current) return;
    stopping.current = true;
    try {
      await send(active, word);
    } finally {
      stopping.current = false;
    }
  }

  async function send(active: RecorderPort, word: TrainerWord) {
    const key = wordKey(word);
    setPhase('checking');
    const capture = await active.stop();
    if (capture === null) {
      if (live.current) setPhase('idle');
      return;
    }
    const url = URL.createObjectURL(capture.blob);
    urls.current.push(url);
    const said = await sayWord({
      exerciseId,
      attemptId,
      itemId: word.itemId,
      word: written,
      capture,
      explanationLanguage: locale,
    });
    if (!live.current) return;
    const server = said.peaks !== null && said.peaks.length > 0 && said.durationMs !== null;
    const totalMs = server ? said.durationMs! : capture.seconds * 1000;
    const result: PrecheckResult | null = said.answer.kind === 'heard' ? said.answer.result : null;
    const heard = heardWord(result?.feedback?.words ?? [], word.word, totalMs);
    if (unclear(heard)) setWeakHere((all) => new Set(all).add(key));
    if (said.answer.kind === 'line' && said.answer.line === 'closed') setClosed(true);
    if (said.answer.kind === 'line' && said.answer.line === 'tryLimit') {
      setSpent((all) => new Set(all).add(word.word));
    }
    // The wave and «listen to yourself» stay even when the try was not heard (Q3).
    setTries((all) => {
      const old = all[key];
      if (old !== undefined) URL.revokeObjectURL(old.url);
      return {
        ...all,
        [key]: {
          url,
          totalMs,
          peaks: server ? said.peaks! : capture.envelope,
          heard,
          answer: said.answer,
        },
      };
    });
    setPhase('idle');
  }

  // The timer calls the functions of the latest render, not of the one that started it.
  useEffect(() => {
    onAuto.current = { stop: () => void finish(), silent: giveUp };
  });

  // The microphone opens with the trainer, so the room is heard before the first try too; a refusal
  // is said when «Say it» asks again.
  useEffect(() => {
    port.current ??= createPort();
    const active = port.current;
    void active.open().then((opened) => {
      if (opened === 'ok' || port.current !== active) return;
      active.close();
      port.current = null;
    });
  }, [createPort]);

  // Between tries the open microphone hears the room.
  useEffect(() => {
    if (phase === 'rec') return;
    const timer = setInterval(() => {
      const active = port.current;
      if (active === null || !active.isOpen()) return;
      ear.hear(active.loudness(), performance.now());
    }, AUTO_STOP_POLL_MS);
    return () => clearInterval(timer);
  }, [phase, ear]);

  // The automatic stop listens while a try records.
  useEffect(() => {
    if (phase !== 'rec') return;
    const auto = createAutoStop(undefined, background.current);
    const began = performance.now();
    const timer = setInterval(() => {
      const active = port.current;
      if (active === null) return;
      const verdict = auto.feed(active.loudness(), performance.now() - began);
      if (verdict === 'go') return;
      clearInterval(timer);
      if (verdict === 'stop') onAuto.current.stop();
      else onAuto.current.silent();
    }, AUTO_STOP_POLL_MS);
    return () => clearInterval(timer);
  }, [phase]);

  /* ── The waves ─────────────────────────────────────────────────────── */

  const reference =
    refState?.state === 'ready' && refState.reference.status === 'ok' ? refState.reference : null;
  const attempt = currentKey ? tries[currentKey] : undefined;
  const span = attempt?.heard?.span ?? { fromMs: 0, toMs: attempt?.totalMs ?? 0 };

  const refTrack: WaveTrack | null = reference
    ? {
        key: 'reference',
        label: t('reference'),
        peaks: reference.peaks,
        lengthMs: reference.durationMs,
        marks: referenceMarks(reference.sounds),
      }
    : null;
  const tryTrack: WaveTrack | null = attempt
    ? {
        key: 'try',
        label: t('yours'),
        peaks: slicePeaks(attempt.peaks, attempt.totalMs, span),
        lengthMs: span.toMs - span.fromMs,
        marks: attempt.heard?.marks ?? [],
      }
    : null;
  const scaleMs = sharedScaleMs(refTrack?.lengthMs, tryTrack?.lengthMs);

  function playWave(key: string) {
    if (player.key === key) {
      player.stop();
      return;
    }
    if (key === 'reference' && reference) {
      player.play({ key, url: reference.clipUrl, speed });
    } else if (key === 'try' && attempt) {
      player.play({ key, url: attempt.url, fromMs: span.fromMs, toMs: span.toMs, speed });
    }
  }

  /* ── The screen ────────────────────────────────────────────────────── */

  const idle = phase === 'idle';
  const recording = phase === 'rec';
  const weak = current ? current.weak || weakHere.has(wordKey(current)) : false;
  const heardResult = attempt?.answer.kind === 'heard' ? attempt.answer.result : null;
  /** The model answered, but the word is not in what it heard: nothing about it was measured. */
  const untimed = heardResult !== null && heardResult.ai.status === 'ok' && attempt?.heard === null;

  let body: ReactNode;
  if (load.state === 'loading') {
    body = <Note role="status">{t('loading')}</Note>;
  } else if (load.state === 'failed') {
    body = (
      <div className="flex flex-col items-start gap-3">
        <Note role="alert">{t('loadFailed')}</Note>
        <Ghost onClick={retryWords}>{t('retry')}</Ghost>
      </div>
    );
  } else if (!current) {
    body = <Note>{t('empty')}</Note>;
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <span className="text-xs text-(--ssz-text-muted)" role="status">
          {t('position', { n: index + 1, total: words.length })}
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="text-4xl font-semibold text-(--ssz-text-primary)"
            style={{ fontFamily: 'var(--ssz-font-reading)' }}
            lang={load.state === 'ready' ? load.data.language : undefined}
            data-testid="trainer-word"
          >
            {written}
          </span>
          {weak && (
            <span
              className="rounded-full px-2 py-0.5 text-xs font-medium"
              style={{
                background: 'var(--ssz-color-warning-50)',
                color: 'var(--ssz-color-warning-700)',
              }}
            >
              {t('weak')}
            </span>
          )}
        </div>

        <ReferenceLine
          state={refState}
          playing={player.key === 'reference'}
          loading={player.loading && player.key === 'reference'}
          speed={speed}
          onListen={() => playWave('reference')}
          onSpeed={() => setSpeed((s) => (s === 1 ? 0.75 : 1))}
          onRetry={() => current && retryReference(current)}
          disabled={!idle}
        />

        {(refTrack !== null || tryTrack !== null) && (
          <>
            <WordView
              reference={refTrack}
              attempt={tryTrack}
              scaleMs={scaleMs}
              playing={player.key}
              position={player.position}
              onPlay={playWave}
              disabled={!idle}
            />
            <p className="m-0 text-xs text-(--ssz-text-muted)">{t('tapHint')}</p>
          </>
        )}

        {attempt?.heard?.accuracy != null && (
          <p className="m-0 text-sm text-(--ssz-text-primary)">
            {t('score', { score: Math.round(attempt.heard.accuracy) })}
          </p>
        )}
        {untimed && <Note>{t('notTimed')}</Note>}

        {closed ? (
          <Note>{t('closed')}</Note>
        ) : spent.has(current.word) ? (
          // The refusal's line below says why; the reference and the other words stay open.
          !(attempt?.answer.kind === 'line' && attempt.answer.line === 'tryLimit') && (
            <Note>{t('line.tryLimit')}</Note>
          )
        ) : (
          <button
            type="button"
            disabled={phase === 'checking'}
            onClick={() => void (recording ? finish() : begin())}
            aria-pressed={recording}
            className={cn(
              'flex min-h-[52px] w-full items-center justify-center gap-2 rounded-(--ssz-radius-md) border-2 text-base font-semibold disabled:opacity-60',
              'focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none',
            )}
            style={{
              borderColor: 'var(--ssz-color-primary-500)',
              color: 'var(--ssz-color-primary-700)',
              background: recording ? 'var(--ssz-color-primary-50)' : 'transparent',
            }}
          >
            {recording ? (
              <Square aria-hidden className="size-4 fill-current" />
            ) : (
              <Mic aria-hidden className="size-4" />
            )}
            {phase === 'checking' ? t('checking') : recording ? t('stop') : t('say')}
          </button>
        )}
        {heardNothing && <Note role="alert">{t('line.silent')}</Note>}
        {micError !== null && (
          <Note role="alert">{micError === 'denied' ? t('micDenied') : t('micMissing')}</Note>
        )}
        {attempt?.answer.kind === 'line' && attempt.answer.line !== 'closed' && (
          <Note role="alert">{lineText(t, attempt.answer.line)}</Note>
        )}

        {/* An unmeasured word has no remarks to make — «it reads well» would be a lie (step 13a). */}
        {heardResult !== null && !untimed && (
          <PrecheckPanel result={heardResult} ownPlan={ownPlan} />
        )}
      </div>
    );
  }

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open && idle) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            if (!idle) e.preventDefault();
          }}
          className="fixed inset-0 z-50 flex flex-col bg-(--ssz-bg-base) outline-none"
        >
          <div className="flex items-center gap-3 border-b border-(--ssz-border-default) px-4 py-3">
            <DialogPrimitive.Close asChild>
              <button
                type="button"
                aria-label={t('close')}
                disabled={!idle}
                className="inline-flex size-9 items-center justify-center rounded-(--ssz-radius-sm) border border-(--ssz-border-default) hover:bg-(--ssz-bg-subtle) disabled:opacity-50"
              >
                <X aria-hidden className="size-4" />
              </button>
            </DialogPrimitive.Close>
            <DialogPrimitive.Title className="m-0 text-base font-semibold text-(--ssz-text-primary)">
              {t('title')}
            </DialogPrimitive.Title>
            {/* The pronunciation theory over the trainer (plan 91-pronunciation, Ф6 / T3). */}
            {load.state === 'ready' && teachesTheory(load.data.language) && (
              <TheoryButton className="ml-auto" />
            )}
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[680px] p-4">{body}</div>
          </div>
          {words.length > 1 && (
            <div className="border-t border-(--ssz-border-default)">
              <div className="mx-auto flex w-full max-w-[680px] gap-2.5 p-4">
                <Step
                  label={t('previous')}
                  disabled={index === 0 || !idle}
                  onClick={() => go(index - 1)}
                >
                  <ArrowLeft aria-hidden className="size-4" />
                </Step>
                <Step
                  label={t('next')}
                  disabled={index >= words.length - 1 || !idle}
                  onClick={() => go(index + 1)}
                >
                  <ArrowRight aria-hidden className="size-4" />
                </Step>
              </div>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type T = ReturnType<typeof useTranslations<'ExerciseRunner.readAloud.trainer'>>;

/** Why a try got no remarks. Explicit branches: a template key makes tsc run out of memory here. */
function lineText(
  t: T,
  line: Exclude<Extract<SentenceAnswer, { kind: 'line' }>['line'], 'closed'>,
) {
  switch (line) {
    case 'notReady':
      return t('line.notReady');
    case 'inaudible':
      return t('line.inaudible');
    case 'silent':
      return t('line.silent');
    case 'tryLimit':
      return t('line.tryLimit');
    case 'unsupported':
      return t('line.unsupported');
    default:
      return t('line.failed');
  }
}

/** Why there is no reference, in the learner's words. */
export function noReferenceText(t: T, reason: string): string {
  switch (reason) {
    case 'tone_mismatch':
    case 'tone_unsure':
      return t('noRefTone');
    case 'not_in_lexicon':
      return t('noRefLexicon');
    case 'tone_ambiguous':
      return t('noRefAmbiguous');
    default:
      return t('noRef');
  }
}

/** «Listen» with its speed, or why there is nothing to listen to. */
function ReferenceLine({
  state,
  playing,
  loading,
  speed,
  onListen,
  onSpeed,
  onRetry,
  disabled,
}: {
  state: RefState | undefined;
  playing: boolean;
  loading: boolean;
  speed: Speed;
  onListen: () => void;
  onSpeed: () => void;
  onRetry: () => void;
  disabled: boolean;
}) {
  const t = useTranslations('ExerciseRunner.readAloud.trainer');
  if (state === undefined || state.state === 'loading') {
    return <Note role="status">{t('refLoading')}</Note>;
  }
  if (state.state === 'failed') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Note>{t('refFailed')}</Note>
        <Ghost onClick={onRetry}>{t('retry')}</Ghost>
      </div>
    );
  }
  if (state.reference.status === 'none') {
    return (
      <div className="flex flex-col gap-1">
        <Note>{noReferenceText(t, state.reference.reason)}</Note>
        <Note>{t('noRefHint')}</Note>
      </div>
    );
  }
  return (
    <div className="flex gap-2.5">
      <button
        type="button"
        aria-pressed={playing}
        disabled={disabled}
        onClick={onListen}
        className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-(--ssz-radius-md) text-base font-medium text-(--ssz-text-primary) hover:brightness-95 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none"
        style={{ background: 'var(--ssz-color-primary-50)' }}
      >
        {playing ? (
          <Pause aria-hidden className="size-4" />
        ) : (
          <Play aria-hidden className="size-4" />
        )}
        {loading ? t('refLoading') : t('listen')}
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={speed !== 1}
        aria-label={t('slower')}
        onClick={onSpeed}
        className={cn(
          'min-h-12 min-w-16 rounded-(--ssz-radius-md) border-2 px-3 text-sm tabular-nums focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none',
          speed !== 1
            ? 'border-(--ssz-color-primary-500) bg-(--ssz-color-primary-50) text-(--ssz-color-primary-700)'
            : 'border-(--ssz-border-default) text-(--ssz-text-secondary)',
        )}
      >
        {t('slowerShort')}
      </button>
    </div>
  );
}

function Note({ children, role }: { children: ReactNode; role?: 'status' | 'alert' }) {
  return (
    <p role={role} className="m-0 text-sm text-(--ssz-text-secondary)">
      {children}
    </p>
  );
}

function Ghost({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-(--ssz-radius-sm) border border-(--ssz-border-strong) px-3 py-1.5 text-sm font-medium text-(--ssz-text-primary) hover:bg-(--ssz-bg-subtle)"
    >
      {children}
    </button>
  );
}

function Step({
  children,
  label,
  disabled,
  onClick,
}: {
  children: ReactNode;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-11 flex-1 items-center justify-center rounded-(--ssz-radius-md) border border-(--ssz-border-default) text-(--ssz-text-primary) hover:bg-(--ssz-bg-subtle) disabled:opacity-45"
    >
      {children}
    </button>
  );
}
