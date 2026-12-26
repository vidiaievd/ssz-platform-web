'use client';

import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  CircleAlert,
  Headphones,
  Lock,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useContainerWidth } from '@/hooks';
import {
  ProsodyControls,
  hasPhraseMarks,
  wholeTextView,
  type ProsodySettings,
  type PromptProsody,
} from '@/features/student/prosody';
import { ExerciseAudioPlayer, type ExerciseAudioEngine } from '@/features/student/exercises/audio';
import type { RecorderHandle } from '@/features/student/exercises/recorder';
import {
  chosenIndex,
  clockSeconds,
  clockWarns,
  COUNTDOWN_SECONDS,
  formatSeconds,
  isShort,
  left,
  micOk,
  micSilent,
  recordedCount,
  recordedShare,
  shortOnes,
  submitBlock,
  takesOf,
  type RecorderConfig,
  type StudentProjection,
  type SubmittedRecording,
} from '@/lib/shared-kernel/read-aloud';

import {
  Clock,
  Material,
  Meter,
  RA_CAPS,
  RA_FOCUS,
  RecHead,
  RecHeadAside,
  ReviewSteps,
  RubricGuide,
  TakeNumber,
  TakePlayer,
  takeRowStyle,
  type TakeSource,
} from './read-aloud-parts';

/** A carried prompt, named for the «passed» list above the recorder. */
export interface CarriedItem {
  itemId: string;
  label: string;
  /** The try it was passed in, from 1. */
  attempt: number;
}

export type ReadAloudLayout = 'phone' | 'desktop';
export type ReadAloudStage = 'draft' | 'sent' | 'graded';

/** Wider than a phone frame: the body centres itself and breathes. */
const DESKTOP_AT = 560;

export interface ReadAloudBodyProps {
  projection: StudentProjection;
  /** The machine and its hardware — `useRecorder` over the kernel's reducer. */
  recorder: RecorderHandle;
  config: RecorderConfig;
  /** The exercise's title, from the lesson item; the projection's own otherwise. */
  title?: string;
  /** Replaces the author's instruction line, which the reader translates per learner. */
  instruction?: string;
  stage: ReadAloudStage;
  /**
   * `sent` with nobody to listen (plan 79, step 2.1d): no «with the teacher» step, and the
   * card says the recordings are kept but no one will hear them.
   */
  unread?: boolean;
  /** A machine checks the reading by itself, not a teacher (plan 82): `sent` and `graded`. */
  byAi?: boolean;
  /**
   * `sent` to the machine: `reading` while the screen waits for its verdict, `slow` once it
   * stopped waiting — the verdict still comes, to «My work».
   */
  aiWait?: 'reading' | 'slow' | null;
  /** `unread` because the machine could not check it after all, not because none was asked. */
  dropped?: boolean;
  /**
   * A fresh try from the `unread` card: no verdict is coming to end this one, and without it
   * a self-study learner could never record the exercise again.
   */
  onRedo?: () => void;
  /** Where a take can be heard from — by its `blob:` URL before the upload, its asset after. */
  sourceOf: (ref: string | null, assetId: string | null) => TakeSource;
  /**
   * Prompts passed in an earlier try, which the recorder does not hold: `projection.prompts` and
   * `config.prompts` are the ones still to record, these are shown as done (phase 11b).
   */
  carried?: readonly CarriedItem[];
  /** What was handed in, for the players after sending. */
  submitted?: readonly SubmittedRecording[];
  /** The teacher's verdict, drawn under the handed-in takes in `graded`. */
  graded?: ReactNode;
  /**
   * `sent` to a school that has a model listen first (plan 80; OQ-110): its provisional
   * verdict, or that it is coming — drawn under the «with the teacher» card.
   */
  aiFirst?: ReactNode;
  /**
   * The author's answer and, for work nobody reviews, the learner's own rating (platform plan 91,
   * 1a.4) — drawn under the `unread` card and under the verdict.
   */
  outcome?: ReactNode;
  /** Off while the outcome below plays the handed-in recordings itself (plan 104). */
  takesListed?: boolean;
  onSubmit: () => void;
  onRetryUpload: (itemId: string, n: number) => void;
  submitting?: boolean;
  error?: string | null;
  /**
   * At a school the work goes to be read; on one's own it is only finished — «Done», and no
   * «a teacher listens» (OPEN-QUESTIONS П-9). True when unknown.
   */
  schoolLearner?: boolean;
  /** False in a static preview: everything renders, nothing accepts input. */
  interactive?: boolean;
  /** Forces a layout — the builder preview's phone/desktop switch, and tests (jsdom measures 0). */
  layout?: ReadAloudLayout;
  accent: string;
  /** The model reading or the partner's line — the audio layer, never a second way (RA-R9). */
  audio?: ExerciseAudioEngine;
  /**
   * The pronunciation layer under a `read` passage (plan 86): the switches, and the layer per
   * prompt id once fetched. Absent in the builder preview and wherever the layer is not offered.
   */
  prosody?: ReadAloudProsody;
}

export interface ReadAloudProsody {
  settings: ProsodySettings;
  onSettings: (settings: ProsodySettings) => void;
  loading: boolean;
  /** Per prompt id; the text guards against a layer drawn for other words. */
  layers: Readonly<Record<string, PromptProsody>>;
  /**
   * Opens the pronunciation trainer (platform plan 95, П-8): word by word against a reference,
   * over this screen. Absent where there is no attempt to try against (a preview).
   */
  onTrainer?: () => void;
}

/**
 * `read_aloud`, as the learner records it — the prototype's `Runner` (plan 70 §7.9).
 *
 * Controlled, and it decides nothing: which phase the recorder is in, which take is chosen,
 * whether the hand-in is allowed and why not are the kernel's (`recorder.ts`), read here
 * through its selectors. Nothing on this screen scores speech (README idea 3); after sending
 * there is only «hos læreren» until a person has listened — or, for a reading a machine checks
 * by itself (plan 82), «the machine is listening» until its verdict comes.
 *
 * One column on every device, as in the prototype; on a wide screen it centres itself. The
 * mode changes only the material above the recorder (README «What the type is for»).
 */
export function ReadAloudBody({
  projection,
  recorder,
  config,
  title,
  instruction,
  stage,
  unread = false,
  byAi = false,
  aiWait = null,
  dropped = false,
  onRedo,
  sourceOf,
  carried = [],
  submitted = [],
  graded,
  aiFirst,
  outcome,
  takesListed = true,
  onSubmit,
  onRetryUpload,
  submitting = false,
  error = null,
  schoolLearner = true,
  interactive = true,
  layout,
  accent,
  audio,
  prosody,
}: ReadAloudBodyProps) {
  const t = useTranslations('ExerciseRunner.readAloud');
  const [root, width] = useContainerWidth();
  const wide = (layout ?? (width >= DESKTOP_AT ? 'desktop' : 'phone')) === 'desktop';

  const { state } = recorder;
  const prompts = projection.prompts;
  const prompt = prompts[state.index];
  const heading = title?.trim() || projection.title.trim() || t('defaultTitle');
  const shown = instruction?.trim() || projection.instruction.trim() || t('defaultInstruction');
  const audioOn = audio !== undefined && audio.audio.enabled;
  const labelOf = (id: string) => {
    const i = prompts.findIndex((p) => p.id === id);
    return prompts[i]?.label.trim() || t('promptN', { n: i + 1 });
  };

  if (prompt === undefined) {
    return (
      <div ref={root} className="p-(--ssz-space-4) text-sm text-(--ssz-text-muted)">
        {t('noPrompts')}
      </div>
    );
  }

  // A dialogue or monologue prompt has no `text`, and a prompt with no layer would match it:
  // `undefined === undefined` let the layer of nothing through and the screen fell over.
  const promptLayer = prosody?.layers[prompt.id];
  const recorded = recordedCount(state, config);

  return (
    <div
      ref={root}
      className="flex w-full flex-col gap-(--ssz-space-4)"
      style={wide ? { maxWidth: 680, marginInline: 'auto' } : undefined}
    >
      {/* wb-run-top */}
      <div className="flex items-center gap-2.5">
        <span className="min-w-0 truncate text-xs text-(--ssz-text-muted)">{heading}</span>
        <div
          className="h-1 flex-1 overflow-hidden rounded-full"
          style={{ background: 'var(--ssz-bg-muted)' }}
          role="progressbar"
          aria-label={t('progress')}
          aria-valuemin={0}
          aria-valuemax={prompts.length}
          aria-valuenow={recorded}
        >
          <i
            className="block h-full"
            style={{
              width: `${(recorded / prompts.length) * 100}%`,
              background: 'var(--ssz-color-primary-500)',
              transition: 'width var(--ssz-duration-slow) var(--ssz-ease-out)',
            }}
          />
        </div>
        <span className="text-xs tabular-nums text-(--ssz-text-muted)">
          {state.index + 1}/{prompts.length}
        </span>
      </div>
      <p className="m-0 text-sm text-(--ssz-text-secondary)">{shown}</p>

      {stage === 'draft' ? (
        <>
          {carried.length > 0 && <CarriedList items={carried} />}
          {audioOn && <ExerciseAudioPlayer eng={audio} tone="quiet" interactive={interactive} />}
          {projection.rubric !== undefined && <RubricGuide criteria={projection.rubric} />}

          {prompts.length > 1 && prompt.label.trim() !== '' && (
            <span className={`text-(--ssz-text-muted) ${RA_CAPS}`}>{prompt.label}</span>
          )}
          {prosody !== undefined && projection.mode === 'read' && (
            <ProsodyControls
              settings={prosody.settings}
              onChange={prosody.onSettings}
              loading={prosody.loading}
              melody={hasPhraseMarks(Object.values(prosody.layers).map((p) => p.layer))}
              sentences={false}
            />
          )}
          {/* What is handed in is the whole passage, so it is always drawn whole (OQ-S3 s19, П-8):
              saying a piece of it is the trainer's, below the recorder. */}
          <Material
            mode={projection.mode}
            prompt={prompt}
            language={projection.language}
            {...(prosody !== undefined &&
            promptLayer !== undefined &&
            promptLayer.text === prompt.text
              ? {
                  prosody: {
                    layer: promptLayer.layer,
                    sounds: promptLayer.sounds,
                    view: wholeTextView(prosody.settings),
                  },
                }
              : {})}
          />

          <RecorderBlock
            recorder={recorder}
            config={config}
            mode={projection.mode}
            interactive={interactive}
            sourceOf={sourceOf}
            onRetryUpload={onRetryUpload}
          />

          {prompts.length > 1 && (
            <div className="flex items-center">
              <NavButton
                disabled={state.index === 0 || !interactive}
                onClick={() => recorder.goto(state.index - 1)}
                icon={<ArrowLeft size={14} aria-hidden="true" />}
              >
                {t('prev')}
              </NavButton>
              <span className="flex-1" />
              <NavButton
                disabled={state.index >= prompts.length - 1 || !interactive}
                onClick={() => recorder.goto(state.index + 1)}
                iconRight={<ArrowRight size={14} aria-hidden="true" />}
              >
                {t('next')}
              </NavButton>
            </div>
          )}

          {prosody?.onTrainer !== undefined && projection.mode === 'read' && (
            <TrainerButton
              onClick={prosody.onTrainer}
              disabled={!interactive || BUSY_PHASES.includes(state.phase)}
            />
          )}

          <SubmitActions
            recorder={recorder}
            config={config}
            labelOf={labelOf}
            interactive={interactive}
            submitting={submitting}
            error={error}
            schoolLearner={schoolLearner}
            onSubmit={onSubmit}
            accent={accent}
          />
        </>
      ) : (
        <>
          {!unread && <ReviewSteps graded={stage === 'graded'} byAi={byAi} />}
          {(takesListed ? submitted : []).map((r, i) => (
            <div key={r.itemId} className="flex items-center gap-2.5" style={takeRowStyle(false)}>
              <TakeNumber n={i + 1} />
              <TakePlayer
                source={sourceOf(null, r.assetId)}
                seconds={r.seconds}
                label={t('submittedTake', { label: labelOf(r.itemId) })}
                interactive={interactive}
              />
            </div>
          ))}
          {stage === 'sent' && (
            <div
              role="status"
              className="flex flex-col gap-2 rounded-(--ssz-radius-md) border p-(--ssz-space-4) text-sm"
              style={{
                background: 'var(--ssz-color-primary-50)',
                borderColor: 'var(--ssz-color-primary-200)',
                color: 'var(--ssz-color-primary-800)',
              }}
            >
              <p className="m-0">
                {unread ? (
                  <>
                    <b>{t('sent.unreadTitle')}</b>
                    {dropped && <> {t('sent.droppedBody')}</>}
                  </>
                ) : byAi ? (
                  <>
                    <b>{t('sent.aiTitle')}</b>{' '}
                    {aiWait === 'slow' ? t('sent.aiSlow') : t('sent.aiBody')}
                  </>
                ) : (
                  <>
                    <b>{t('sent.title')}</b> {t('sent.body')}
                  </>
                )}
              </p>
              {unread && onRedo !== undefined && (
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={!interactive}
                  className={`self-start text-[12.5px] font-semibold underline underline-offset-2 ${RA_FOCUS}`}
                >
                  {t('graded.redo')}
                </button>
              )}
            </div>
          )}
          {stage === 'sent' && aiFirst}
          {stage === 'sent' && unread && outcome}
          {stage === 'graded' && graded}
          {stage === 'graded' && outcome}
        </>
      )}
    </div>
  );
}

/** The recorder is taking the microphone: nothing else may start or leave. */
const BUSY_PHASES: readonly string[] = ['prep', 'count', 'rec', 'stopping'];

/** «Practice words» — secondary, under the recorder (П-8): the hand-in stays the main action. */
function TrainerButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  const t = useTranslations('ExerciseRunner.readAloud.trainer');
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 self-stretch rounded-(--ssz-radius-md) border px-4 py-2.5 text-sm font-semibold text-(--ssz-text-primary) hover:bg-(--ssz-bg-subtle) disabled:opacity-45 ${RA_FOCUS}`}
      style={{ borderColor: 'var(--ssz-border-strong)' }}
    >
      <AudioLines size={15} aria-hidden="true" />
      {t('open')}
    </button>
  );
}

/** Prompts that already passed: nothing to record, nothing to open (phase 11b). */
function CarriedList({ items }: { items: readonly CarriedItem[] }) {
  const t = useTranslations('ExerciseRunner.readAloud');
  return (
    <div
      role="status"
      className="flex flex-col gap-1.5 rounded-(--ssz-radius-md) border p-(--ssz-space-3) text-sm"
      style={{
        background: 'var(--ssz-color-success-50)',
        borderColor: 'var(--ssz-color-success-500)',
        color: 'var(--ssz-color-success-700)',
      }}
    >
      <b>{t('carried.title', { n: items.length })}</b>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {items.map((c) => (
          <li key={c.itemId} className="flex items-center gap-2">
            <Check size={14} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{c.label}</span>
            <span className="text-xs">{t('carried.inAttempt', { attempt: c.attempt })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NavButton({
  children,
  disabled,
  onClick,
  icon,
  iconRight,
}: {
  children: ReactNode;
  disabled: boolean;
  onClick: () => void;
  icon?: ReactNode;
  iconRight?: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center gap-[7px] rounded-(--ssz-radius-sm) px-[13px] py-2 text-sm font-medium text-(--ssz-text-secondary) hover:bg-(--ssz-bg-subtle) disabled:opacity-45 ${RA_FOCUS}`}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  );
}

/** `ra-recbtn`: full width, 52px, red with a white dot — or the stop and ghost variants. */
function RecButton({
  children,
  variant = 'rec',
  disabled = false,
  onClick,
}: {
  children: ReactNode;
  variant?: 'rec' | 'stop' | 'ghost';
  disabled?: boolean;
  onClick: () => void;
}) {
  const look =
    variant === 'stop'
      ? { background: 'var(--ssz-color-neutral-900)', color: '#fff', border: 'none' }
      : variant === 'ghost'
        ? {
            background: 'var(--ssz-bg-subtle)',
            color: 'var(--ssz-text-primary)',
            border: '1px solid var(--ssz-border-strong)',
          }
        : { background: 'var(--ssz-color-error-500)', color: '#fff', border: 'none' };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-[52px] w-full items-center justify-center gap-[9px] rounded-(--ssz-radius-md) text-base font-semibold hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45 ${RA_FOCUS}`}
      style={look}
    >
      {variant !== 'ghost' && (
        <span
          aria-hidden="true"
          className="block shrink-0 bg-white"
          style={
            variant === 'stop'
              ? { width: 12, height: 12, borderRadius: 3 }
              : { width: 14, height: 14, borderRadius: '50%' }
          }
        />
      )}
      {children}
    </button>
  );
}

/** `wb-msg`: a small line with an icon — muted, or the error tone. */
function Msg({ children, tone, icon }: { children: ReactNode; tone?: 'error'; icon: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : undefined}
      className="m-0 flex items-start gap-[5px] text-xs [&>svg]:mt-px [&>svg]:shrink-0"
      style={{
        color: tone === 'error' ? 'var(--ssz-color-error-700)' : 'var(--ssz-text-muted)',
      }}
    >
      {icon}
      <span>{children}</span>
    </p>
  );
}

/** The `ra-rec` box: the recorder, phase by phase (plan 70 §3.3, §7.9). */
function RecorderBlock({
  recorder,
  config,
  mode,
  interactive,
  sourceOf,
  onRetryUpload,
}: {
  recorder: RecorderHandle;
  config: RecorderConfig;
  mode: StudentProjection['mode'];
  interactive: boolean;
  sourceOf: ReadAloudBodyProps['sourceOf'];
  onRetryUpload: ReadAloudBodyProps['onRetryUpload'];
}) {
  const t = useTranslations('ExerciseRunner.readAloud');
  const { state, levels } = recorder;
  const prompt = config.prompts[state.index];
  if (prompt === undefined) return null;
  const { phase } = state;
  const rec = config.recording;

  const frame =
    phase === 'rec' || phase === 'stopping'
      ? {
          borderColor: 'var(--ssz-color-error-500)',
          boxShadow: '0 0 0 3px var(--ssz-color-error-50)',
        }
      : phase === 'prep' || phase === 'count'
        ? { borderColor: 'var(--ssz-color-warning-500)' }
        : { borderColor: 'var(--ssz-border-default)' };

  let body: ReactNode;

  if (phase === 'mic') {
    const ok = micOk(state);
    const silent = micSilent(state);
    body = (
      <>
        <RecHead>
          <Headphones size={13} aria-hidden="true" />
          {t('mic.head')}
        </RecHead>
        <p className="m-0 text-xs text-(--ssz-text-muted)">{t('mic.hint')}</p>
        <Meter levels={levels} tone="calm" />
        {(ok || silent) && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-(--ssz-radius-md) border text-sm"
            style={{
              padding: '10px 12px',
              ...(ok
                ? {
                    background: 'var(--ssz-color-success-50)',
                    borderColor: 'var(--ssz-color-success-500)',
                    color: 'var(--ssz-color-success-700)',
                  }
                : {
                    background: 'var(--ssz-bg-subtle)',
                    borderColor: 'var(--ssz-border-default)',
                    color: 'var(--ssz-text-primary)',
                  }),
            }}
          >
            {ok ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <CircleAlert size={15} aria-hidden="true" />
            )}
            {ok ? t('mic.ok') : t('mic.silent')}
          </div>
        )}
        {/* The check advises; it never locks the student out (Q7-A). */}
        <RecButton variant="ghost" disabled={!interactive} onClick={recorder.ready}>
          {t('mic.ready')}
        </RecButton>
      </>
    );
  } else if (phase === 'denied' || phase === 'noDevice') {
    body = (
      <>
        <RecHead>
          <Headphones size={13} aria-hidden="true" />
          {t('mic.head')}
        </RecHead>
        <Msg tone="error" icon={<CircleAlert size={13} aria-hidden="true" />}>
          {phase === 'denied' ? t('mic.denied') : t('mic.noDevice')}
        </Msg>
        <RecButton variant="ghost" disabled={!interactive} onClick={recorder.retryMic}>
          {t('retry')}
        </RecButton>
      </>
    );
  } else if (phase === 'prep' || phase === 'count') {
    body = (
      <>
        <RecHead>{t('prep.head')}</RecHead>
        {phase === 'prep' ? (
          <Clock seconds={clockSeconds(state, prompt)} warn />
        ) : (
          <span
            aria-live="assertive"
            className="text-2xl font-bold tabular-nums"
            style={{ fontFamily: 'var(--ssz-font-mono)', color: 'var(--ssz-color-warning-700)' }}
          >
            {Math.max(1, COUNTDOWN_SECONDS - state.t)}
          </span>
        )}
        <span className="text-xs text-(--ssz-text-muted)">
          {phase !== 'prep'
            ? t('count.sub')
            : mode === 'read'
              ? t('prep.sub.read')
              : mode === 'monologue'
                ? t('prep.sub.monologue')
                : t('prep.sub.dialogue')}
        </span>
        {phase === 'prep' && (
          <RecButton disabled={!interactive} onClick={recorder.startNow}>
            {t('prep.startNow')}
          </RecButton>
        )}
      </>
    );
  } else if (phase === 'rec' || phase === 'stopping') {
    body = (
      <>
        <RecHead>
          <span
            className="inline-flex items-center gap-1.5"
            style={{ color: 'var(--ssz-color-error-700)' }}
          >
            <i
              aria-hidden="true"
              className="block size-2 rounded-full motion-reduce:animate-none"
              style={{
                background: 'var(--ssz-color-error-500)',
                animation: 'ra-pulse 1.1s var(--ssz-ease-out) infinite',
              }}
            />
            {t('rec.head')}
          </span>
          <RecHeadAside>{t('rec.max', { time: formatSeconds(prompt.maxSeconds) })}</RecHeadAside>
        </RecHead>
        <Clock seconds={clockSeconds(state, prompt)} warn={clockWarns(state, prompt)} />
        <Meter levels={levels} tone="live" />
        <div
          className="h-1 overflow-hidden rounded-full"
          style={{ background: 'var(--ssz-bg-muted)' }}
        >
          <i
            className="block h-full"
            style={{
              width: `${recordedShare(state, prompt) * 100}%`,
              background: 'var(--ssz-color-error-500)',
              transition: 'width 120ms linear',
            }}
          />
        </div>
        <RecButton variant="stop" disabled={phase === 'stopping'} onClick={recorder.stop}>
          {t('rec.stop')}
        </RecButton>
      </>
    );
  } else {
    // idle / review
    const own = takesOf(state, prompt.id);
    const pick = chosenIndex(state, config, prompt.id);
    const remaining = left(state, config, prompt.id);
    const chosen = own[pick];
    const short = chosen !== undefined && isShort(chosen, prompt);
    body = (
      <>
        <RecHead>
          <Headphones size={13} aria-hidden="true" />
          {t('idle.head', { n: rec.takes - remaining, total: rec.takes })}
          <RecHeadAside>
            {t('idle.range', {
              min: formatSeconds(prompt.minSeconds),
              max: formatSeconds(prompt.maxSeconds),
            })}
          </RecHeadAside>
        </RecHead>

        {state.notice === 'interrupted' && (
          <Msg tone="error" icon={<CircleAlert size={13} aria-hidden="true" />}>
            {t('interrupted')}
          </Msg>
        )}

        {own.length > 0 && rec.listenBack ? (
          <div
            role={rec.chooseBest ? 'radiogroup' : undefined}
            aria-label={rec.chooseBest ? t('chooseTake') : undefined}
            className="flex flex-col gap-[7px]"
          >
            {own.map((take, i) => {
              const selected = rec.chooseBest && pick === i;
              // By place, not by `n`: a refused take leaves a gap in the numbers.
              const label = t('take.label', { n: i + 1 });
              return (
                <div key={take.n} className="flex flex-col gap-1">
                  <div
                    className="flex items-center gap-2.5"
                    style={{
                      ...takeRowStyle(selected),
                      cursor: rec.chooseBest && interactive ? 'pointer' : undefined,
                    }}
                    onClick={() => rec.chooseBest && interactive && recorder.choose(i)}
                  >
                    {rec.chooseBest ? (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={t('chooseThis', { label })}
                        disabled={!interactive}
                        onClick={(e) => {
                          e.stopPropagation();
                          recorder.choose(i);
                        }}
                        className={`rounded-full ${RA_FOCUS}`}
                      >
                        <TakeNumber n={i + 1} selected={selected} />
                      </button>
                    ) : (
                      <TakeNumber n={i + 1} />
                    )}
                    <TakePlayer
                      source={sourceOf(take.ref, take.assetId)}
                      seconds={take.seconds}
                      label={label}
                      uploading={take.upload === 'pending'}
                      interactive={interactive}
                    />
                  </div>
                  {take.upload === 'failed' && (
                    <UploadFailed
                      canRetry={take.ref !== null && interactive}
                      onRetry={() => onRetryUpload(prompt.id, take.n)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : own.length > 0 ? (
          <>
            <p className="m-0 text-xs text-(--ssz-text-muted)">{t('noListenBack')}</p>
            {own
              .filter((take) => take.upload === 'failed')
              .map((take) => (
                <UploadFailed
                  key={take.n}
                  canRetry={take.ref !== null && interactive}
                  onRetry={() => onRetryUpload(prompt.id, take.n)}
                />
              ))}
          </>
        ) : null}

        {short && (
          <Msg tone="error" icon={<CircleAlert size={13} aria-hidden="true" />}>
            {t('short', { min: formatSeconds(prompt.minSeconds) })}
          </Msg>
        )}

        {remaining > 0 ? (
          <RecButton disabled={!interactive} onClick={recorder.begin}>
            {own.length > 0 ? t('again', { left: remaining }) : t('start')}
          </RecButton>
        ) : (
          <Msg icon={<Lock size={13} aria-hidden="true" />}>{t('spent', { n: rec.takes })}</Msg>
        )}
        {rec.chooseBest && own.length > 1 && (
          <p className="m-0 text-xs text-(--ssz-text-muted)">{t('chosenNote')}</p>
        )}
      </>
    );
  }

  return (
    <div
      className="flex flex-col gap-3 rounded-(--ssz-radius-md) border p-(--ssz-space-4)"
      style={{ background: 'var(--ssz-bg-surface)', ...frame }}
    >
      {body}
    </div>
  );
}

function UploadFailed({ canRetry, onRetry }: { canRetry: boolean; onRetry: () => void }) {
  const t = useTranslations('ExerciseRunner.readAloud');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Msg tone="error" icon={<CircleAlert size={13} aria-hidden="true" />}>
        {t('uploadFailed')}
      </Msg>
      {canRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`text-xs font-semibold underline underline-offset-2 ${RA_FOCUS}`}
          style={{ color: 'var(--ssz-color-error-700)' }}
        >
          {t('retry')}
        </button>
      )}
    </div>
  );
}

/** `wb-run-actions`: the hand-in, and the line that says why it is off (DECISIONS §7). */
function SubmitActions({
  recorder,
  config,
  labelOf,
  interactive,
  submitting,
  error,
  schoolLearner,
  onSubmit,
  accent,
}: {
  recorder: RecorderHandle;
  config: RecorderConfig;
  labelOf: (id: string) => string;
  interactive: boolean;
  submitting: boolean;
  error: string | null;
  schoolLearner: boolean;
  onSubmit: () => void;
  accent: string;
}) {
  const t = useTranslations('ExerciseRunner.readAloud');
  const tRunner = useTranslations('ExerciseRunner');
  const { state } = recorder;
  const block = submitBlock(state, config);
  const busy = BUSY_PHASES.includes(state.phase);

  const note =
    block === 'unrecorded'
      ? t('left', { n: config.prompts.length - recordedCount(state, config) })
      : block === 'short'
        ? t('tooShort', { labels: shortOnes(state, config).map(labelOf).join(', ') })
        : block === 'uploading'
          ? t('uploading')
          : schoolLearner
            ? t('readByTeacher')
            : null;
  // A hand-in that cannot be made yet is not drawn (OPEN-QUESTIONS П-9, as on the phone): a dead
  // button under the recorder read as a second, broken control. The note says what is left.
  const shown = submitting || (block === null && !busy);

  return (
    <div className="flex flex-col gap-2">
      {shown && (
        <button
          type="button"
          disabled={!interactive || submitting}
          onClick={onSubmit}
          className={`w-full rounded-(--ssz-radius-sm) p-3 text-sm font-semibold text-white disabled:opacity-50 ${RA_FOCUS}`}
          style={{ background: accent }}
        >
          {submitting ? t('sending') : schoolLearner ? t('submit') : tRunner('handInDone')}
        </button>
      )}
      {note !== null && <p className="m-0 text-center text-xs text-(--ssz-text-muted)">{note}</p>}
      {error !== null && (
        <p
          role="alert"
          className="m-0 text-center text-xs"
          style={{ color: 'var(--ssz-color-error-700)' }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
