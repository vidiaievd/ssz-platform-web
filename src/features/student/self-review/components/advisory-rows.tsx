'use client';

import { useTranslations } from 'next-intl';

import type { AdvisoryRemark, AdvisorySpeechMark, SpeechTaskResult } from '../types';
import type { Dispute } from '../use-dispute';

export const QUIET_BUTTON =
  'self-start rounded py-1 text-[12.5px] text-(--ssz-text-secondary) underline underline-offset-2 hover:text-(--ssz-text-primary) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) disabled:opacity-60';

const RESULT_TONE: Record<SpeechTaskResult, string> = {
  yes: 'var(--ssz-feedback-ok-fg)',
  partly: 'var(--ssz-text-primary)',
  no: 'var(--ssz-feedback-no-fg)',
};

export function useResultLabel(): (result: SpeechTaskResult) => string {
  const t = useTranslations('ExerciseRunner.selfReview.speech');
  return (result) =>
    result === 'yes' ? t('taskYes') : result === 'partly' ? t('taskPartly') : t('taskNo');
}

export function MarkResult({ result }: { result: SpeechTaskResult }) {
  const label = useResultLabel();
  return (
    <b className="text-[13px]" style={{ color: RESULT_TONE[result] }}>
      {label(result)}
    </b>
  );
}

/** One speech task's mark: its name, the result, why, and the learner's «I disagree». */
export function SpeechMarkBox({
  mark,
  name,
  dispute,
}: {
  mark: AdvisorySpeechMark;
  /** Null until the names are read, or for a task this map does not know. */
  name: string | null;
  dispute: Dispute;
}) {
  const t = useTranslations('ExerciseRunner.selfReview.speech');
  return (
    <div className="flex flex-col gap-1 rounded-[9px] bg-(--ssz-bg-surface-subtle) px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-[11px] uppercase tracking-wide text-(--ssz-text-muted)">{t('task')}</p>
          {name !== null && <p className="text-[13.5px] font-semibold">{name}</p>}
        </div>
        <MarkResult result={mark.result} />
      </div>
      {mark.reason !== '' && <p className="text-[13px] leading-relaxed">{mark.reason}</p>}
      {mark.disputed && <p className="text-[12.5px] text-(--ssz-text-secondary)">{t('noted')}</p>}
      <button
        type="button"
        className={QUIET_BUTTON}
        disabled={dispute.busy}
        onClick={() => dispute.toggle('speech-marks', mark.index, !mark.disputed)}
      >
        {mark.disputed ? t('agreeAgain') : t('disagree')}
      </button>
    </div>
  );
}

/**
 * «I said something else» under a remark. Offered only until the work is rated: the rules of
 * the remarks leave with the rating.
 */
export function RemarkDispute({
  remark,
  rated,
  spoken,
  dispute,
}: {
  remark: AdvisoryRemark;
  rated: boolean;
  spoken: boolean;
  dispute: Dispute;
}) {
  const t = useTranslations('ExerciseRunner.selfReview.speech');
  return (
    <>
      {remark.disputed && (
        <p className="text-[12.5px] text-(--ssz-text-secondary)">{t('withdrawn')}</p>
      )}
      {!rated && (
        <button
          type="button"
          className={QUIET_BUTTON}
          disabled={dispute.busy}
          aria-pressed={remark.disputed}
          onClick={() => dispute.toggle('remarks', remark.index, !remark.disputed)}
        >
          {remark.disputed ? t('restore') : spoken ? t('saidOther') : t('notMistake')}
        </button>
      )}
    </>
  );
}

export function DisputeProblem({ dispute }: { dispute: Dispute }) {
  const t = useTranslations('ExerciseRunner.selfReview.speech');
  if (dispute.problem === null) return null;
  return (
    <p role="status" className="text-[12.5px] text-(--ssz-feedback-no-fg)">
      {dispute.problem === 'rated' ? t('disputeRated') : t('disputeFailed')}
    </p>
  );
}
