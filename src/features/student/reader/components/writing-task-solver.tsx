'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSchoolLearner } from '@/features/student/exercises/api/use-school-learner';

import {
  fetchDraft,
  fetchLastAttempt,
  handedInFromStatus,
  handedInFromSubmit,
  ratesOwnWork,
  AttemptRequestError,
  resolveSubmitFailure,
  useAiVerdictWait,
  useSaveDraft,
  useStartAttempt,
  useSubmitAnswer,
  type HandedIn,
  type SubmitFailureResolution,
} from '@/features/student/exercises/api/use-attempt';
import type { AttemptRecord } from '@/features/student/exercises/types/attempts';
import {
  GRADED_ACCENT,
  readWritingTaskProjection,
  submitGate,
  WritingTaskBody,
  WritingTaskGraded,
  type DraftSaveState,
  type WritingTaskPhase,
  type WritingTaskValue,
} from '@/features/student/exercises/runner';
import type { StudentProjection } from '@/lib/shared-kernel/writing-task';
import { useExerciseAudio } from '@/features/student/exercises/audio';
import { SchoolTaskLocked } from '@/features/school-lifecycle';
import { recentSchoolRefusal } from '@/features/school-lifecycle/types';
import { ErrorState, LearningSkeleton } from '@/features/learning';
import {
  AiFirstPanel,
  AiReviewPanel,
  aiFirstFromAttempt,
  aiFirstFromSubmit,
  type AiFirstTarget,
} from '@/features/student/ai-review';
import {
  PrecheckButton,
  PrecheckResultPanel,
  usePrecheckAvailability,
  usePrecheckRun,
} from '@/features/student/precheck';
import { WorkOutcome } from '@/features/student/self-review';

export interface WritingTaskSolverProps {
  exerciseId: string;
  /** Instruction text in the learner's language, from the exercise's instructions. */
  instruction?: string;
  /** Language of the instructions, sent when the attempt starts. */
  language: string;
  /** Fired once, on the first submission. Always `null` — nothing here is auto-judged. */
  onChecked?: (ok: boolean | null) => void;
}

/** How long the text may sit unchanged before it is saved. */
const AUTOSAVE_QUIET_MS = 1200;

/**
 * `writing_task` played against the server.
 *
 * The template with no auto-check by construction: there is no key to compare a whole
 * text against, so every submission goes to a teacher and this screen never says whether
 * the work was right. What it does own is the writing itself — which makes losing it the
 * worst failure available here, and why the draft is saved on the server rather than in
 * this browser (`useSaveDraft`).
 *
 * The state machine is the handoff's, minus the stage that does not exist:
 *
 *     draft ──Lever til læreren──▶ sent ──teacher grades──▶ graded
 *
 * `graded` is reached by coming back, not by waiting here: the teacher's verdict arrives
 * hours later, through the queue and the notification that follows it.
 */
export function WritingTaskSolver({
  exerciseId,
  instruction,
  language,
  onChecked,
}: WritingTaskSolverProps) {
  const t = useTranslations('ExerciseRunner');
  // On one's own the work is only finished — «Done», and no teacher reads it (OPEN-QUESTIONS П-9).
  const schoolLearner = useSchoolLearner();

  const start = useStartAttempt(exerciseId);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [projection, setProjection] = useState<StudentProjection | null>(null);
  /**
   * The document as the engine dealt it, kept for the audio layer alone: the projection is
   * the kernel's own shape and has no room for a block that is not the template's.
   *
   * No transcript state here, and none is owed: a clip on this template is a stimulus, and
   * what it says is not an answer being withheld.
   */
  const [document, setDocument] = useState<unknown>(null);
  const audio = useExerciseAudio(document);
  /** Set when the task arrived with its answer key still on it — see the reader. */
  const [unusable, setUnusable] = useState(false);

  const submit = useSubmitAnswer(exerciseId, attemptId);
  const saveDraft = useSaveDraft(exerciseId, attemptId);
  // The rehearsal with a model (plan 84): offered where the school allows it, and only while
  // the work is still a draft. Nothing is handed in by it.
  const precheckOn = usePrecheckAvailability();
  const precheck = usePrecheckRun(exerciseId, attemptId, !schoolLearner);

  const [value, setValue] = useState<WritingTaskValue>({ text: '', ticked: [] });
  const [phase, setPhase] = useState<WritingTaskPhase>('draft');
  /**
   * Who reads the text once it is `sent` (plan 79, steps 2.1d and 2.3c2): a teacher, a model
   * this screen waits for, or nobody — the card under the read-only text says which.
   */
  const [handedIn, setHandedIn] = useState<HandedIn>('review');
  /** The hand-in a model reads before the teacher (plan 80; OQ-110), shown under «sent». */
  const [aiFirst, setAiFirst] = useState<AiFirstTarget | null>(null);
  const [attemptNo, setAttemptNo] = useState(1);
  const [saveState, setSaveState] = useState<DraftSaveState>('idle');
  /** The verdict the learner came back to, or the model's that this screen waited for. */
  const [verdict, setVerdict] = useState<AttemptRecord | null>(null);
  /** The handed-in attempt a model is reading, while this screen waits for its verdict. */
  const [awaited, setAwaited] = useState<string | null>(null);
  /**
   * The attempt that was handed in — the one whose key and self-rating the result card reads
   * (plan 91, 1a.4). Not `attemptId`: coming back opens a fresh attempt beside the finished one.
   */
  const [closedId, setClosedId] = useState<string | null>(null);
  const [sendFailure, setSendFailure] = useState<SubmitFailureResolution | null>(null);
  const [confirmingDelivery, setConfirmingDelivery] = useState(false);
  /**
   * Set when the school that owns the course stopped after this attempt was opened (plan 90, live
   * check block 12; owner's decision): the draft is shown read only and nothing is handed in. From
   * the resume answer, or from a hand-in refused because the school stopped meanwhile.
   */
  const [lockedBy, setLockedBy] = useState<'suspended' | 'closed' | 'purged' | null>(null);

  /** Wall-clock since the attempt opened; the engine records it per submission. */
  const openedAt = useRef(0);
  /** The saved text gets one chance to appear, when the task arrives. */
  const restoreConsidered = useRef(false);

  const startMutate = start.mutate;
  const begin = useCallback(() => {
    startMutate(
      { language },
      {
        onSuccess: async (data) => {
          const task = readWritingTaskProjection(data.exerciseContent);
          if (task === null) {
            setUnusable(true);
            return;
          }

          setAttemptId(data.attemptId);
          setProjection(task);
          setLockedBy(data.schoolStatus ?? null);
          setDocument(data.exerciseContent);
          openedAt.current = Date.now();

          if (restoreConsidered.current) return;
          restoreConsidered.current = true;

          // Two pasts to look at, and they answer different questions. The draft is
          // unfinished writing on the attempt that is open now — it carries over even
          // when re-opening the page restarted the attempt (the start route moves it).
          // The last finished attempt is work already handed in, and it outranks a
          // draft: a learner who submitted and came back must not be shown an editable
          // field with an older version of the text they already sent.
          const [draft, last] = await Promise.all([
            fetchDraft(exerciseId, data.attemptId),
            fetchLastAttempt(exerciseId),
          ]);

          if (last !== null && last.templateCode === 'writing_task') {
            const submitted = readSubmitted(last.submittedAnswer);
            if (submitted !== null) {
              setValue(submitted);
              setVerdict(last);
              setClosedId(last.id);
              const reader = handedInFromStatus(last.status, last.schoolId, last.advisory);
              setPhase(reader === 'passed' ? 'graded' : 'sent');
              setHandedIn(reader);
              setAiFirst(aiFirstFromAttempt(last));
              // Back within the seconds a model takes: wait for it here, as after a hand-in.
              if (reader === 'ai') setAwaited(last.id);
              return;
            }
          }

          const saved = readSubmitted(draft?.draftAnswer);
          if (saved !== null) {
            setValue(saved);
            if (draft?.draftSavedAt != null) setSaveState('saved');
          }
        },
      },
    );
  }, [startMutate, language, exerciseId]);

  useEffect(() => {
    begin();
  }, [begin]);

  const aiWait = useAiVerdictWait(
    exerciseId,
    awaited,
    phase === 'sent' && handedIn === 'ai',
    (attempt) => {
      setVerdict(attempt);
      if (attempt.status === 'NO_REVIEWER') {
        // No model could read it after all: closed, and nobody else will.
        setHandedIn('dropped');
      } else {
        setPhase('graded');
        setHandedIn('passed');
      }
    },
  );

  const retry = useCallback(() => {
    setUnusable(false);
    begin();
  }, [begin]);

  /**
   * Autosave: after the typing stops, and only while there is an attempt to save into.
   *
   * Debounced rather than per keystroke — a request per character would be a request per
   * character — and deliberately not on an interval either: a learner who stops writing
   * mid-sentence and closes the tab is exactly the case this exists for, and an interval
   * would leave up to its own length of that sentence unsaved.
   */
  const autosaveOn = projection?.settings.autosave ?? false;
  const saveDraftMutate = saveDraft.mutate;
  useEffect(() => {
    // A locked draft is only read: putting the restored text back would be a write for nothing.
    if (!autosaveOn || phase !== 'draft' || attemptId === null || lockedBy !== null) return;
    if (value.text === '' && value.ticked.length === 0) return;

    const id = setTimeout(() => {
      saveDraftMutate(
        {
          draftAnswer: {
            text: value.text,
            ticked: value.ticked,
            elapsedSeconds: Math.max(0, Math.round((Date.now() - openedAt.current) / 1000)),
          },
        },
        {
          onSuccess: () => setSaveState('saved'),
          // Deliberately quiet. The learner can see their own text on the screen; a red
          // line about a failed background save would tell them something is wrong with
          // work that is, at this moment, perfectly safe in front of them. The next
          // keystroke tries again.
          onError: () => setSaveState('idle'),
        },
      );
    }, AUTOSAVE_QUIET_MS);
    return () => clearTimeout(id);
  }, [value, autosaveOn, phase, attemptId, saveDraftMutate, lockedBy]);

  if (!unusable && (start.isPending || (start.isSuccess && projection === null))) {
    return <LearningSkeleton variant="list" rows={4} />;
  }
  if (unusable || start.isError || projection === null || attemptId === null) {
    return <ErrorState onRetry={retry} />;
  }

  if (lockedBy !== null && phase === 'draft') {
    return (
      <SchoolTaskLocked
        line={
          instruction === undefined || instruction === '' ? projection.instruction : instruction
        }
        draft={value.text}
        status={lockedBy}
      />
    );
  }

  const gate = submitGate(projection, value.text);
  // The reader owns the instruction line — it is translated per learner, while the
  // projection carries the author's own. One or the other, never both on the screen.
  const task =
    instruction === undefined || instruction === '' ? projection : { ...projection, instruction };

  function send() {
    if (projection === null) return;
    setSendFailure(null);
    submit.mutate(
      {
        submittedAnswer: { text: value.text, ticked: value.ticked },
        timeSpentSeconds: Math.max(0, Math.round((Date.now() - openedAt.current) / 1000)),
      },
      {
        onSuccess: (data) => {
          setPhase('sent');
          setClosedId(data.attemptId);
          const reader = handedInFromSubmit(data);
          setHandedIn(reader);
          setAiFirst(aiFirstFromSubmit(data));
          if (reader === 'ai') setAwaited(data.attemptId);
          setSaveState('idle');
          // Always `null`: a written text is never judged by the machine, and reporting
          // anything else would put a verdict on the reader's card that no one gave.
          onChecked?.(null);
        },
        onError: async (error) => {
          if (attemptId === null) return;
          if (error instanceof AttemptRequestError && error.code === 'SCHOOL_NOT_ACTIVE') {
            // Retrying will not help until the school is open again: lock instead of «try again».
            setLockedBy(recentSchoolRefusal() ?? 'suspended');
            return;
          }
          setConfirmingDelivery(true);
          const resolution = await resolveSubmitFailure(exerciseId, attemptId);
          setConfirmingDelivery(false);
          if (resolution === 'delivered') {
            setPhase('sent');
            setClosedId(attemptId);
            onChecked?.(null);
          } else {
            setSendFailure(resolution);
          }
        },
      },
    );
  }

  const note =
    gate.block === 'short'
      ? t('writingTask.needMore', {
          min: projection.settings.minWords,
          left: gate.remaining,
        })
      : gate.block === 'long'
        ? t('writingTask.tooLong', { max: projection.settings.maxWords })
        : schoolLearner
          ? t('writingTask.readByTeacher')
          : null;
  // A hand-in that cannot be made yet is not drawn (OPEN-QUESTIONS П-9, as on the phone): the
  // note says what is left instead of a dimmed button.
  const sending = submit.isPending || confirmingDelivery;
  /**
   * On one's own nobody reads the hand-in, so the rehearsal is the review there is: «Check»
   * comes first and filled, the hand-in second (plan 91, phase 1a, point 2).
   */
  const precheckFirst = precheckOn && !schoolLearner;
  const precheckButton = (
    <PrecheckButton
      run={precheck}
      draft={value.text.trim() === '' ? null : { text: value.text, ticked: value.ticked }}
      disabled={sending}
      primary={precheckFirst}
    />
  );

  /**
   * Every edit, and the "saving" line that goes with it.
   *
   * The line is set here rather than in the autosave effect: an effect that flips it on
   * every keystroke is a cascading render, and this is the honest place anyway — the
   * learner typed, so from their point of view there is now something unsaved.
   */
  function changeValue(next: WritingTaskValue) {
    setValue(next);
    if (autosaveOn && phase === 'draft') setSaveState('saving');
  }

  /**
   * Back to a blank draft for another try.
   *
   * A new attempt, not an edit of the old one: the submitted text is what the teacher
   * read and commented on, and it stays as it was. `begin` starts that attempt, and the
   * restore inside it is skipped — `restoreConsidered` has already fired, which is what
   * keeps the finished attempt from pulling the learner straight back into `graded`.
   */
  function rewrite() {
    setValue({ text: '', ticked: [] });
    setPhase('draft');
    setHandedIn('review');
    setAiFirst(null);
    setAwaited(null);
    setClosedId(null);
    setAttemptNo((n) => n + 1);
    setVerdict(null);
    setSaveState('idle');
    setSendFailure(null);
    begin();
  }

  return (
    <div>
      <WritingTaskBody
        task={task}
        audio={audio}
        value={value}
        onValueChange={changeValue}
        phase={phase}
        attemptNo={attemptNo}
        saveState={saveState}
        accent={GRADED_ACCENT}
      />

      {phase === 'draft' ? (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {precheckFirst && precheckButton}
            {(gate.canSubmit || sending) && (
              <button
                type="button"
                disabled={sending}
                onClick={send}
                className={`rounded-xl border-[1.5px] px-5 py-2.5 text-[14px] font-bold disabled:opacity-60 ${
                  precheckFirst ? 'bg-transparent' : 'text-white'
                }`}
                style={
                  precheckFirst
                    ? { borderColor: GRADED_ACCENT, color: GRADED_ACCENT }
                    : { borderColor: GRADED_ACCENT, background: GRADED_ACCENT }
                }
              >
                {sending
                  ? t('writingTask.sending')
                  : schoolLearner
                    ? t('writingTask.send')
                    : t('handInDone')}
              </button>
            )}
            {precheckOn && !precheckFirst && precheckButton}
            {note !== null && <span className="text-[12.5px] text-(--ssz-text-muted)">{note}</span>}

            {/* 47.0.B: what a failed send actually did, resolved against the server first. */}
            {sendFailure === 'not-delivered' && (
              <span className="text-[12.5px] text-(--ssz-feedback-no-fg)">
                {t('writingTask.sendFailedRetry')}
              </span>
            )}
            {sendFailure === 'unconfirmed' && (
              <span className="text-[12.5px] text-(--ssz-feedback-no-fg)">
                {t('writingTask.sendUnconfirmed')}
              </span>
            )}
          </div>
          {precheckOn && <PrecheckResultPanel run={precheck} ownPlan={!schoolLearner} />}
        </>
      ) : phase === 'sent' ? (
        <div
          className="mt-4 rounded-2xl border px-4 py-3"
          style={{
            borderColor: 'var(--ssz-border-default)',
            background: 'var(--ssz-bg-surface-subtle)',
          }}
        >
          <p className="text-[14px] font-semibold text-(--ssz-text-primary)">
            {ratesOwnWork(handedIn)
              ? t('selfReview.done')
              : handedIn === 'ai'
                ? t('aiReview.reading')
                : handedIn === 'dropped'
                  ? t('aiReview.gaveUp')
                  : t('writingTask.delivered')}
          </p>
          {handedIn === 'ai' ? (
            <p
              className="mt-1 text-[12.5px] text-(--ssz-text-secondary)"
              role="status"
              aria-live="polite"
            >
              {aiWait === 'slow' ? t('aiReview.slow') : t('aiReview.readingWhen')}
            </p>
          ) : (
            handedIn === 'review' && (
              <p className="mt-1 text-[12.5px] text-(--ssz-text-secondary)">
                {t('writingTask.deliveredWhen')}
              </p>
            )
          )}
          {/* Nobody reads it (plan 91, 1a.4): the author's answer and the learner's own rating. */}
          {(ratesOwnWork(handedIn) || handedIn === 'dropped') && closedId !== null && (
            <WorkOutcome exerciseId={exerciseId} attemptId={closedId} revision={handedIn} />
          )}
          {/* Nobody will ask for a rewrite, so the learner may start one (plan 91, 1.8-56),
            as the self-checked read_aloud, short_answer and error_correction already allow. */}
          {(ratesOwnWork(handedIn) || handedIn === 'dropped') && (
            <button
              type="button"
              onClick={rewrite}
              className="mt-3 text-[12.5px] font-semibold underline underline-offset-2"
              style={{ color: GRADED_ACCENT }}
            >
              {t('writingTask.rewriteUnread')}
            </button>
          )}
          {handedIn === 'review' && aiFirst !== null && (
            <div className="mt-3">
              <AiFirstPanel
                exerciseId={exerciseId}
                attemptId={aiFirst.attemptId}
                templateCode="writing_task"
                initial={aiFirst.initial}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <WritingTaskGraded
            passed={verdict?.passed ?? null}
            revision={projection.settings.revision}
            showRubric={projection.settings.showRubric}
            snapshot={verdict?.rubricSnapshot ?? null}
            marks={verdict?.rubricMarks ?? null}
            score={verdict?.score ?? null}
            comment={verdict?.reviewComment ?? null}
            onRewrite={rewrite}
            nextAttemptNo={attemptNo + 1}
          />
          {/* The author's answer beside the verdict (plan 91, 1a.3a): `showModel: afterGraded`. */}
          {verdict !== null && (
            <WorkOutcome exerciseId={exerciseId} attemptId={verdict.id} revision={verdict.status} />
          )}
          {/* A model's marks: its remarks under the label that says whose they are. Its
            summary is the comment on the card above already. */}
          {verdict?.reviewedBy === 'ai' && (
            <div className="mt-3">
              <AiReviewPanel
                exerciseId={exerciseId}
                attemptId={verdict.id}
                templateCode="writing_task"
                showSummary={false}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * A stored answer or draft as this runner can use it.
 *
 * Read rather than trusted: the column holds whatever an older client put there, and a
 * shape that is not this one must cost the restore, not the render. A missing `ticked`
 * is normal — every task with `showPlan: false` submits without one.
 */
export function readSubmitted(raw: unknown): WritingTaskValue | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;

  const { text, ticked } = raw as { text?: unknown; ticked?: unknown };
  if (typeof text !== 'string') return null;

  return {
    text,
    ticked: Array.isArray(ticked)
      ? ticked.filter((id): id is string => typeof id === 'string')
      : [],
  };
}
