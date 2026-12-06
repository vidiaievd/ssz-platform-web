'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  AttemptRequestError,
  fetchLastAttempt,
  handedInFromStatus,
  handedInFromSubmit,
  ratesOwnWork,
  resolveSubmitFailure,
  useAiVerdictWait,
  useAnswerQuestion,
  useStartAttempt,
  useSubmitAnswer,
  type HandedIn,
} from '@/features/student/exercises/api/use-attempt';
import {
  PRACTICE_ACCENT,
  readShortAnswerProjection,
  ShortAnswerBody,
  type ShortAnswerPhase,
  type ShortAnswerTally,
} from '@/features/student/exercises/runner';
import {
  EMPTY_WALK,
  nextSkipped,
  nextUnreached,
  type ShortAnswerWalk,
} from '@/features/student/exercises/runner/short-answer-walk';
import type { AttemptRecord, ResumedAnswer } from '@/features/student/exercises/types/attempts';
import type {
  ProjectedQuestion,
  StudentProjection,
  StudentResult,
} from '@/lib/shared-kernel/short-answer';
import { useExerciseAudio } from '@/features/student/exercises/audio';
import { ErrorState, LearningSkeleton } from '@/features/learning';
import {
  AiFirstPanel,
  AiReviewPanel,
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
import { useSchoolLearner } from '@/features/student/exercises/api/use-school-learner';
import { submitPassed } from '@/features/student/exercises/lib/submit-passed';

export interface ShortAnswerSolverProps {
  exerciseId: string;
  /** Instruction text in the learner's language, from the exercise's instructions. */
  instruction?: string;
  /** Language of the instructions, sent when the attempt starts. */
  language: string;
  /** Fired once, when the set is closed. `null` when a teacher has it. */
  onChecked?: (ok: boolean | null) => void;
  /**
   * True when the set is one card in a stack of tasks rather than the whole screen.
   * The stack draws its own progress over the section, so the set drops its own bar and
   * keeps only the counter that says which question is open.
   */
  stacked?: boolean;
}

const EMPTY_TALLY: ShortAnswerTally = { pass: 0, partial: 0, fail: 0 };

/**
 * `short_answer` played against the server, a question at a time.
 *
 * The set is walked question by question: write, hand in, read the verdict, move on. A
 * question may be skipped and come back to; the set walks the questions not reached yet
 * first, then offers the skipped ones beside sending. Sending with gaps is allowed after a
 * confirmation — the engine grades a gap as an answer that said nothing. Every verdict on the screen came from the engine, because the key is a
 * set of anchor phrases — the answer written in the words the student is being asked to
 * find — and a browser holding it would be holding the answers (plan 51 §3.2).
 *
 * The attempt is still one attempt. Each answer is a command onto it
 * (`POST .../answers`), and the last one closes it with `submit`, which sends every
 * answer in one aggregate and regrades all of them from scratch: a verdict that reached
 * the client is a verdict a client could send back, so none of them is trusted at the
 * close (plan 51 §3.3).
 *
 * A reload continues the set rather than replaying it (plan 51 §8 Q6). The engine hands
 * back an open attempt that already holds answers instead of reporting the conflict the
 * caller would resolve by abandoning it, so the runner picks up at the first question
 * with nothing on it, carrying the earlier answers and their verdicts. What that buys is
 * the rule the spec asks for: a question handed in is handed in, and a reload is not a
 * way to answer it again.
 *
 * A set found fully answered but never closed — a `submit` that did not land — closes
 * itself on arrival instead of showing a screen with nothing left to do on it.
 */
export function ShortAnswerSolver({
  exerciseId,
  instruction,
  language,
  onChecked,
  stacked = false,
}: ShortAnswerSolverProps) {
  const t = useTranslations('ExerciseRunner');

  const start = useStartAttempt(exerciseId);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [projection, setProjection] = useState<StudentProjection | null>(null);
  /**
   * The document as the engine dealt it, kept for the audio layer alone: the projection is
   * the kernel's own shape and has no room for a block that is not the template's
   * (plan 56).
   */
  const [document, setDocument] = useState<unknown>(null);
  /** What the clip said, once the engine hands it over with the last verdict. */
  const [transcript, setTranscript] = useState<{ transcript: string; translation: string } | null>(
    null,
  );
  /** Set when the set arrived with its answer key still on it — see the projection reader. */
  const [unusable, setUnusable] = useState(false);

  const answer = useAnswerQuestion<StudentResult>(exerciseId, attemptId);
  const submit = useSubmitAnswer(exerciseId, attemptId);
  // The rehearsal with a model (plan 84): the question on screen, read without handing it in.
  const precheckOn = usePrecheckAvailability();

  const [index, setIndex] = useState(0);
  /** Questions handed in and skipped — see `ShortAnswerWalk`. */
  const [walk, setWalk] = useState<ShortAnswerWalk>(EMPTY_WALK);
  const [value, setValue] = useState('');
  const [phase, setPhase] = useState<ShortAnswerPhase>('writing');
  const [result, setResult] = useState<StudentResult | null>(null);
  const [tally, setTally] = useState<ShortAnswerTally>(EMPTY_TALLY);
  const [error, setError] = useState<string | null>(null);
  /**
   * The teacher's verdict on the *previous* attempt, once one has read it. Set only on
   * the very first `begin()` (see `reviewConsidered` below) — `useStartAttempt` always
   * hands back a fresh or resumed *live* attempt, never the one a teacher already closed,
   * so this is read separately and shown in its place until the learner asks to redo it.
   */
  const [review, setReview] = useState<AttemptReview | null>(null);
  /** Who reads the set once it is in — a teacher, a model, nobody (plan 79, 2.1d and 2.3c2). */
  const [handedIn, setHandedIn] = useState<HandedIn>('review');
  const schoolLearner = useSchoolLearner();
  /** The hand-in a model reads before the teacher (plan 80; OQ-110), shown under «sent». */
  const [aiFirst, setAiFirst] = useState<AiFirstTarget | null>(null);
  /** The handed-in attempt a model is reading, while this screen waits for its verdict. */
  const [awaited, setAwaited] = useState<string | null>(null);
  /**
   * A set nobody reviews, closed earlier and not rated yet (plan 91, 1a.4): the screen opens on a
   * fresh attempt, so the rating of the closed one is asked above it.
   */
  const [unrated, setUnrated] = useState<string | null>(null);

  /** Every answer handed in, in order — the aggregate `submit` closes the attempt with. */
  const answers = useRef<Array<{ questionId: string; text: string }>>([]);
  /** Wall-clock since the attempt opened; the engine records it per submission. */
  const openedAt = useRef(0);
  /**
   * The one-time read of the previous attempt's verdict. Without this guard, `restart()`
   * calling `begin()` again would read the same closed attempt back — `fetchLastAttempt`
   * has nothing newer to report until the fresh attempt this screen is about to start is
   * itself submitted — and immediately re-show the recap the learner just asked past.
   */
  const reviewConsidered = useRef(false);
  /**
   * Bumped when a resumed attempt turns out to hold every answer and only needs closing.
   * A counter rather than a flag so a second resume — the close failed and the learner
   * asked again — is a new arrival rather than the same one already dealt with.
   */
  const [arrival, setArrival] = useState(0);
  /** The arrival already closed, so an effect re-run cannot submit the set twice. */
  const closedArrival = useRef(0);

  /**
   * Pick up a set where it was left, from what the engine says is already in.
   *
   * The verdicts come back with the answers, so the tally is the one the learner was
   * shown rather than a recount, and the earlier answers go back into the aggregate the
   * closing `submit` sends — leaving them out would hand in a set missing everything
   * answered before the reload. Unknown ids are dropped: the key can be edited between
   * sittings, and a question that no longer exists is not one to walk back to.
   */
  const resume = useCallback((set: StudentProjection, answered: ResumedAnswer[]) => {
    const known = answered.filter((a) => set.questions.some((q) => q.id === a.questionId));

    answers.current = known.map(({ questionId, text }) => ({ questionId, text }));
    setTally(
      known.reduce<ShortAnswerTally>(
        (counts, a) => ({ ...counts, [a.verdict]: counts[a.verdict] + 1 }),
        EMPTY_TALLY,
      ),
    );
    setResult(null);
    setValue('');
    setError(null);

    const handedIn = new Set(known.map((a) => a.questionId));
    // Skips are not kept between sittings: a question skipped before the reload is simply
    // one not reached yet.
    setWalk({ answered: [...handedIn], skipped: [] });
    const next = set.questions.findIndex((q) => !handedIn.has(q.id));

    if (next === -1) {
      // Every question is in and the attempt is still open: the close is what is missing.
      setIndex(Math.max(0, set.questions.length - 1));
      if (known.length > 0) setArrival((n) => n + 1);
      return;
    }

    setIndex(next);
    setPhase('writing');
  }, []);

  const startMutate = start.mutate;
  const begin = useCallback(() => {
    startMutate(
      { language },
      {
        onSuccess: async (data) => {
          const set = readShortAnswerProjection(data.exerciseContent);
          if (set === null) {
            setUnusable(true);
            return;
          }

          setAttemptId(data.attemptId);
          setProjection(set);
          setDocument(data.exerciseContent);
          setTranscript(null);
          openedAt.current = Date.now();
          resume(set, data.answeredQuestions ?? []);

          if (reviewConsidered.current) return;
          reviewConsidered.current = true;

          const saved = await fetchLastAttempt(exerciseId);
          // A string, not merely "not null": an attempt read back from an engine that
          // predates review carries no such field at all.
          if (saved !== null && typeof saved.reviewedAt === 'string') {
            setReview(readReview(saved));
          } else if (saved !== null && saved.status === 'NO_REVIEWER' && saved.selfRating == null) {
            setUnrated(saved.id);
          }
        },
      },
    );
  }, [startMutate, language, resume, exerciseId]);

  useEffect(() => {
    begin();
  }, [begin]);

  // The model's verdict replaces the closing screen with the recap, as a teacher's does
  // when the learner comes back.
  const aiWait = useAiVerdictWait(exerciseId, awaited, handedIn === 'ai', (attempt) => {
    if (typeof attempt.reviewedAt === 'string') {
      setReview(readReview(attempt));
      setHandedIn(handedInFromStatus(attempt.status));
    } else {
      // No model could read it after all: closed, and nobody else will.
      setHandedIn('dropped');
    }
  });

  /**
   * The listening layer, mounted once for the whole set rather than per question: the
   * allowance, the gate and the playthrough belong to the exercise, and walking to the
   * next question is not a new hearing of the clip.
   */
  const audio = useExerciseAudio(document);

  const retry = useCallback(() => {
    setUnusable(false);
    begin();
  }, [begin]);

  const submitMutate = submit.mutate;
  /**
   * Close the set: the last `Ferdig` submits every answer at once.
   *
   * The verdicts collected along the way are not sent — the validator recomputes all of
   * them from the text and the current key, which is what makes the score, the routing
   * and the teacher's breakdown independent of anything this browser decided.
   *
   * A callback rather than a plain function because a resumed set can arrive with
   * nothing left to answer, and closing it is then an effect rather than a click.
   */
  const closeSet = useCallback(() => {
    if (attemptId === null) return;
    const openAttemptId = attemptId;
    setPhase('done');

    submitMutate(
      {
        submittedAnswer: { answers: answers.current },
        timeSpentSeconds: Math.max(0, Math.round((Date.now() - openedAt.current) / 1000)),
      },
      {
        onSuccess: (data) => {
          const reader = handedInFromSubmit(data);
          setHandedIn(reader);
          setAiFirst(aiFirstFromSubmit(data));
          if (reader === 'ai') setAwaited(openAttemptId);
          onChecked?.(data.requiresReview ? null : submitPassed(data));
        },
        onError: async () => {
          // The work may well have landed: the engine accepts a submission before it
          // scores or routes it, so a lost response is not a lost set. Asking is the only
          // way to tell, and the answer decides what the exercise is marked as.
          const resolution = await resolveSubmitFailure(exerciseId, openAttemptId);
          if (resolution === 'delivered') onChecked?.(null);
          else setError(t('shortAnswer.closeFailed'));
        },
      },
    );
  }, [attemptId, exerciseId, onChecked, submitMutate, t]);

  // A set resumed with every question already in needs no screen — it needs closing.
  useEffect(() => {
    if (arrival === 0 || arrival === closedArrival.current || attemptId === null) return;
    closedArrival.current = arrival;
    closeSet();
  }, [arrival, attemptId, closeSet]);

  if (!unusable && (start.isPending || (start.isSuccess && projection === null))) {
    return <LearningSkeleton variant="list" rows={4} />;
  }
  if (unusable || start.isError || projection === null || attemptId === null) {
    return <ErrorState onRetry={retry} />;
  }

  // The reader owns the instruction line — it is translated per learner, while the
  // projection carries the author's own, in the language being learned. One or the
  // other, never both above every question (plan 50's rule for `writing_task`, and the
  // answer to plan 51 phase 3's open question).
  const set =
    instruction === undefined || instruction === '' ? projection : { ...projection, instruction };

  // Captured out of state: the guard above narrowed both, but a hoisted function
  // declaration does not carry that narrowing into its body.
  const { questions } = projection;
  const question = questions[index];

  function hand() {
    if (question === undefined || answer.isPending) return;
    const { id: questionId } = question;
    setError(null);

    answer.mutate(
      { questionId, text: value },
      {
        onSuccess: (data) => {
          answers.current = [...answers.current, { questionId, text: value }];
          setWalk((w) => ({
            answered: [...w.answered, questionId],
            skipped: w.skipped.filter((id) => id !== questionId),
          }));
          setResult(data.result);
          // Only ever sent with the last verdict of the set — one clip covers every
          // question, so the engine holds it back until there is nothing left to answer.
          if (data.audioTranscript !== undefined) setTranscript(data.audioTranscript);
          setTally((counts) => ({
            ...counts,
            [data.result.verdict]: counts[data.result.verdict] + 1,
          }));
          setPhase('submitted');
        },
        // A refusal the engine will keep making (this question is already in, the attempt
        // is closed) reads the same to the learner as a network failure — but only one of
        // them is worth pressing the button again for, so they are told apart.
        onError: (e) =>
          setError(
            e instanceof AttemptRequestError && e.status === 422
              ? t('shortAnswer.handedInAlready')
              : t('shortAnswer.sendFailed'),
          ),
      },
    );
  }

  const ids = questions.map((q) => q.id);

  /** Open the question at `target`, or the review of the gaps when there is none. */
  function goTo(target: number | null) {
    setResult(null);
    setValue('');
    setError(null);
    if (target === null) {
      setPhase('review');
      return;
    }
    setIndex(target);
    setPhase('writing');
  }

  /** The next question not reached yet — or, with none left, send the set. */
  function next() {
    const target = nextUnreached(ids, index, walk);
    if (target !== null) {
      goTo(target);
      return;
    }
    setResult(null);
    setValue('');
    setError(null);
    closeSet();
  }

  /** Pass over the question on screen: nothing is sent, and it stays open. */
  function skip() {
    if (question === undefined || answer.isPending) return;
    const skipped = {
      ...walk,
      skipped: [...walk.skipped.filter((id) => id !== question.id), question.id],
    };
    setWalk(skipped);
    goTo(nextUnreached(ids, index, skipped));
  }

  function backToSkipped() {
    goTo(nextSkipped(ids, index, walk));
  }

  /**
   * Start the set over — a new attempt, not an edit of the closed one.
   *
   * The answers already handed in stay where they were written, on the attempt a teacher
   * may be reading; this walks the questions again from the first.
   */
  function restart() {
    setIndex(0);
    setWalk(EMPTY_WALK);
    setValue('');
    setResult(null);
    setTally(EMPTY_TALLY);
    setError(null);
    setPhase('writing');
    setReview(null);
    setHandedIn('review');
    setAiFirst(null);
    setAwaited(null);
    setUnrated(null);
    answers.current = [];
    begin();
  }

  return (
    <div>
      {unrated !== null && phase === 'writing' && review === null && (
        <div className="mb-4">
          <WorkOutcome exerciseId={exerciseId} attemptId={unrated} revision="unread" />
        </div>
      )}
      {review !== null ? (
        <ShortAnswerReviewRecap
          exerciseId={exerciseId}
          review={review}
          projection={projection}
          onAgain={restart}
        />
      ) : (
        <ShortAnswerBody
          set={set}
          index={index}
          value={value}
          onValueChange={setValue}
          phase={phase}
          result={result}
          tally={tally}
          sending={answer.isPending}
          error={error}
          handedIn={handedIn}
          ownWork={!schoolLearner}
          aiSlow={aiWait === 'slow'}
          audio={audio}
          audioTranscript={transcript}
          walk={walk}
          onSkip={skip}
          onBackToSkipped={backToSkipped}
          onSubmit={hand}
          onNext={next}
          onRestart={restart}
          showProgressBar={!stacked}
          accent={PRACTICE_ACCENT}
        />
      )}
      {/* Nobody reviews the set (plan 91, 1a.4): the model answers once more and the rating. */}
      {review === null &&
        phase === 'done' &&
        (ratesOwnWork(handedIn) || handedIn === 'dropped') &&
        attemptId !== null && (
          <WorkOutcome exerciseId={exerciseId} attemptId={attemptId} revision={handedIn} />
        )}
      {review === null && phase === 'done' && handedIn === 'review' && aiFirst !== null && (
        <div className="mt-3">
          <AiFirstPanel
            exerciseId={exerciseId}
            attemptId={aiFirst.attemptId}
            templateCode="short_answer"
            initial={aiFirst.initial}
          />
        </div>
      )}
      {precheckOn &&
        projection.settings.aiStage &&
        question !== undefined &&
        phase === 'writing' &&
        review === null && (
          // Remounted per question, so a panel never outlives the text it was about. A set has no
          // key to read before hand-in, so with the author's AI off there is nothing to check
          // (plan 91, 1.8-62).
          <QuestionPrecheck
            key={question.id}
            exerciseId={exerciseId}
            attemptId={attemptId}
            questionId={question.id}
            text={value}
            disabled={answer.isPending}
          />
        )}
    </div>
  );
}

/** «Check» for the open question of a set: the draft is that one answer, as a hand-in carries it. */
function QuestionPrecheck({
  exerciseId,
  attemptId,
  questionId,
  text,
  disabled,
}: {
  exerciseId: string;
  attemptId: string;
  questionId: string;
  text: string;
  disabled: boolean;
}) {
  const schoolLearner = useSchoolLearner();
  const run = usePrecheckRun(exerciseId, attemptId, !schoolLearner);
  const trimmed = text.trim();
  return (
    <div className="mt-3">
      <PrecheckButton
        run={run}
        draft={trimmed === '' ? null : { answers: [{ questionId, text: trimmed }] }}
        disabled={disabled}
      />
      <PrecheckResultPanel run={run} ownPlan={!schoolLearner} />
    </div>
  );
}

/** What a teacher decided about one question, once one has read the submission. */
interface ShortAnswerItemVerdict {
  approved: boolean;
  comment?: string;
}

/** The teacher's decisions, by question. */
type ShortAnswerVerdicts = Record<string, ShortAnswerItemVerdict>;

/** The teacher's verdict on the previous attempt, as this screen holds it. */
interface AttemptReview {
  /** The attempt the verdict is on — not the one this screen has open now. */
  attemptId: string;
  /** A model's verdict, not a teacher's (plan 79, 2.3): the screen must say so. */
  byAi: boolean;
  status: AttemptRecord['status'];
  score: number | null;
  comment: string | null;
  verdicts: ShortAnswerVerdicts;
  /** questionId → the learner's own text on that closed attempt. */
  answers: Record<string, string>;
}

/**
 * The teacher's verdict, out of the attempt record.
 *
 * Read rather than trusted wholesale: the decisions and the submitted answer are both
 * JSON columns upstream, and a shape this screen cannot read is one it should show
 * nothing for rather than crash on.
 */
function readReview(attempt: AttemptRecord): AttemptReview {
  const verdicts: ShortAnswerVerdicts = {};
  for (const decision of attempt.reviewDecisions ?? []) {
    if (typeof decision?.itemId !== 'string') continue;
    verdicts[decision.itemId] = {
      approved: decision.approved === true,
      ...(typeof decision.comment === 'string' && decision.comment.trim() !== ''
        ? { comment: decision.comment }
        : {}),
    };
  }

  const answers: Record<string, string> = {};
  const raw = attempt.submittedAnswer as { answers?: unknown } | null;
  if (raw !== null && typeof raw === 'object' && Array.isArray(raw.answers)) {
    for (const entry of raw.answers) {
      if (typeof entry?.questionId === 'string' && typeof entry?.text === 'string') {
        answers[entry.questionId] = entry.text;
      }
    }
  }

  return {
    attemptId: attempt.id,
    byAi: attempt.reviewedBy === 'ai',
    status: attempt.status,
    score: attempt.score,
    comment:
      typeof attempt.reviewComment === 'string' && attempt.reviewComment.trim() !== ''
        ? attempt.reviewComment
        : null,
    verdicts,
    answers,
  };
}

/**
 * The previous attempt's verdict, read-only — what stands in for the writing form until
 * the learner asks to redo it (plan 47 §4.1).
 *
 * Only the questions a teacher actually decided on are listed: the rest were either
 * accepted outright by the auto-check or never reached a person, and this screen has no
 * honest way to tell those two apart from here — showing nothing for them beats
 * guessing. The reference each one was checked against never appears; only the position
 * in the set and, where the teacher wrote one, the words they chose to explain it with.
 */
function ShortAnswerReviewRecap({
  exerciseId,
  review,
  projection,
  onAgain,
}: {
  exerciseId: string;
  review: AttemptReview;
  projection: StudentProjection;
  onAgain: () => void;
}) {
  const t = useTranslations('ExerciseRunner');
  const decided = projection.questions
    .map((question) => ({ question, verdict: review.verdicts[question.id] }))
    .filter(
      (entry): entry is { question: ProjectedQuestion; verdict: ShortAnswerItemVerdict } =>
        entry.verdict !== undefined,
    );

  return (
    <div
      className="rounded-2xl border px-4 py-3"
      style={{
        borderColor:
          review.status === 'RETURNED'
            ? 'var(--ssz-border-default)'
            : 'var(--ssz-feedback-ok-line)',
        background:
          review.status === 'RETURNED'
            ? 'var(--ssz-bg-surface-subtle)'
            : 'var(--ssz-feedback-ok-bg)',
      }}
    >
      <p
        className="text-[14px] font-semibold"
        style={{
          color:
            review.status === 'RETURNED' ? 'var(--ssz-text-primary)' : 'var(--ssz-feedback-ok-fg)',
        }}
      >
        {review.byAi
          ? review.status === 'RETURNED'
            ? t('aiReview.sentBack')
            : t('aiReview.marked')
          : review.status === 'RETURNED'
            ? t('shortAnswer.review.sentBack')
            : t('shortAnswer.review.marked')}
      </p>
      {review.status !== 'RETURNED' && review.score !== null && (
        <p className="mt-1 text-[12.5px] text-(--ssz-text-secondary)">
          {t('shortAnswer.review.score', { score: review.score })}
        </p>
      )}
      {/* The teacher's own words about the submission as a whole, where they wrote any. */}
      {review.comment !== null && (
        <p className="mt-2 text-[13px] text-(--ssz-text-primary)">{review.comment}</p>
      )}
      {/* The model's remarks under the label that says whose they are. Its summary is the
          comment above already. */}
      {review.byAi && (
        <div className="mt-3">
          <AiReviewPanel
            exerciseId={exerciseId}
            attemptId={review.attemptId}
            templateCode="short_answer"
            showSummary={false}
          />
        </div>
      )}

      {decided.length > 0 && (
        <ol
          className="mt-3 flex flex-col gap-2.5 border-t pt-3"
          style={{ borderColor: 'var(--ssz-border-default)' }}
        >
          {decided.map(({ question, verdict }, index) => {
            const answer = review.answers[question.id];
            return (
              <li key={question.id}>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] font-bold text-(--ssz-text-muted)">
                    {t('shortAnswer.position', { n: index + 1, total: decided.length })}
                  </span>
                  <span
                    className="text-[12px] font-semibold"
                    style={{
                      color: verdict.approved
                        ? 'var(--ssz-feedback-ok-fg)'
                        : 'var(--ssz-feedback-no-fg)',
                    }}
                  >
                    {verdict.approved
                      ? t('shortAnswer.review.itemCounted')
                      : t('shortAnswer.review.itemNotCounted')}
                  </span>
                </div>
                <p className="text-[13.5px] font-semibold">{question.prompt}</p>
                {answer !== undefined && answer.trim() !== '' && (
                  <p className="mt-0.5 text-[13px] text-(--ssz-text-secondary)">{answer}</p>
                )}
                {verdict.comment !== undefined && verdict.comment.trim() !== '' ? (
                  <p className="mt-1 text-[12.5px] text-(--ssz-text-secondary)">
                    {verdict.comment}
                  </p>
                ) : (
                  !verdict.approved && (
                    <p className="mt-1 text-[12.5px] text-(--ssz-text-muted)">
                      {t('shortAnswer.review.itemNotCountedPlain')}
                    </p>
                  )
                )}
              </li>
            );
          })}
        </ol>
      )}

      <button
        type="button"
        onClick={onAgain}
        className="mt-3 text-[12.5px] font-semibold underline underline-offset-2"
        style={{ color: 'var(--ssz-text-secondary)' }}
      >
        {t('shortAnswer.done.again')}
      </button>
    </div>
  );
}
