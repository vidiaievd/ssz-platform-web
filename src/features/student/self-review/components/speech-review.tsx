'use client';

import { useId, useState, type ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import type { AdvisoryReview, AdvisorySpeech, AdvisorySpeechPrompt, ReadAloudKey } from '../types';
import type { Dispute } from '../use-dispute';

import {
  DisputeProblem,
  MarkResult,
  QUIET_BUTTON,
  RemarkDispute,
  SpeechMarkBox,
  useResultLabel,
} from './advisory-rows';

/** What the screen of a live answer knows and the review does not (plan 104). */
export interface SpeechScreen {
  /** The exercise's language — names the tasks and decides the pronunciation link. */
  language: string;
  prompts: { id: string; label: string; partner: string | null }[];
  /** The learner's own recording of a prompt, or null when there is none to play. */
  renderTake: (itemId: string) => ReactNode;
  onRedo?: () => void;
  /** True while the cards play the recordings, so the screen need not list them itself. */
  onTakesShown?: (shown: boolean) => void;
}

const CARD =
  'flex flex-col gap-2.5 rounded-[11px] border-[1.5px] border-(--ssz-border-default) bg-(--ssz-bg-surface) px-3.5 py-3';
const BUTTON =
  'self-start rounded-xl border-[1.5px] border-(--ssz-border-strong) px-4 py-2 text-[13.5px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus)';
const READING = 'var(--ssz-font-reading)';

/** The review can be drawn prompt by prompt: at least one of them was made out. */
export function anyReviewed(speech: AdvisorySpeech | null): boolean {
  return speech !== null && speech.prompts.some((p) => p.status === 'reviewed');
}

/** Nothing could be made out: no marks, no suggestion, and not a zero. */
export function SpeechNotMadeOut({ onRedo }: { onRedo: (() => void) | undefined }) {
  const t = useTranslations('ExerciseRunner.selfReview.speech');
  return (
    <section className={CARD}>
      <h3 className="text-[15px] font-bold">{t('notMadeOutTitle')}</h3>
      <p className="text-[13px] leading-relaxed">{t('notMadeOutBody')}</p>
      {onRedo !== undefined && (
        <button type="button" className={BUTTON} onClick={onRedo}>
          {t('recordAgain')}
        </button>
      )}
    </section>
  );
}

export function SpeechReviewCards({
  advisory,
  speech,
  screen,
  examples,
  names,
  rated,
  dispute,
}: {
  advisory: AdvisoryReview;
  speech: AdvisorySpeech;
  screen: SpeechScreen;
  /** The author's example answers, by prompt, where they may be shown. */
  examples: ReadAloudKey['prompts'];
  names: ReadonlyMap<string, string>;
  rated: boolean;
  dispute: Dispute;
}) {
  const t = useTranslations('ExerciseRunner.selfReview');
  const ts = useTranslations('ExerciseRunner.selfReview.speech');
  const locale = useLocale();
  const reviewed = speech.prompts.filter((p) => p.status === 'reviewed').length;
  const wholeWork = advisory.speechMarks.filter((m) => m.itemKey === null);

  return (
    <div className="flex flex-col gap-3">
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.07em] text-(--ssz-text-accent)">
            <Sparkles aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {t('advisory.label')}
          </span>
          <span className="text-[13.5px] tabular-nums">
            <b>{ts('points', { points: speech.points, max: speech.max })}</b>
            {' · '}
            {ts('reviewedCount', { done: reviewed, total: speech.prompts.length })}
          </span>
        </div>
        {advisory.comment !== null && (
          <p className="text-[14.5px] leading-relaxed" style={{ fontFamily: READING }}>
            {advisory.comment}
          </p>
        )}
        <p className="text-[12.5px] text-(--ssz-text-secondary)">
          {ts.rich('caveat', {
            dotted: (chunks) => <span className={UNSURE}>{chunks}</span>,
          })}
        </p>
        {wholeWork.map((mark) => (
          <SpeechMarkBox
            key={mark.index}
            mark={mark}
            name={names.get(mark.taskKey) ?? null}
            dispute={dispute}
          />
        ))}
      </section>

      {speech.prompts.map((prompt, i) => (
        <PromptCard
          key={prompt.itemId}
          prompt={prompt}
          first={i === 0}
          advisory={advisory}
          speech={speech}
          screen={screen}
          example={examples.find((p) => p.id === prompt.itemId)?.model ?? null}
          names={names}
          rated={rated}
          dispute={dispute}
        />
      ))}

      <DisputeProblem dispute={dispute} />
      <p className="text-[12.5px] text-(--ssz-text-secondary)">
        {ts('notByEar')}{' '}
        {/* A plain <a> with the locale put in by hand: every solver imports this, and the i18n
            router breaks their tests. The trainer is Norwegian only. */}
        {screen.language.startsWith('nb') && (
          <a
            href={`/${locale}/student/pronunciation`}
            target="_blank"
            rel="noopener"
            className="font-semibold text-(--ssz-text-accent) underline"
          >
            {ts('trainPronunciation')}
          </a>
        )}
      </p>
    </div>
  );
}

const UNSURE = 'border-b-2 border-dotted border-(--ssz-border-strong)';

function PromptCard({
  prompt,
  first,
  advisory,
  speech,
  screen,
  example,
  names,
  rated,
  dispute,
}: {
  prompt: AdvisorySpeechPrompt;
  first: boolean;
  advisory: AdvisoryReview;
  speech: AdvisorySpeech;
  screen: SpeechScreen;
  example: string | null;
  names: ReadonlyMap<string, string>;
  rated: boolean;
  dispute: Dispute;
}) {
  const t = useTranslations('ExerciseRunner.selfReview.speech');
  const tr = useTranslations('Review.aiReview');
  const resultLabel = useResultLabel();
  const bodyId = useId();
  const own = screen.prompts.find((p) => p.id === prompt.itemId);
  const title = own?.label ?? prompt.itemId;
  const remarks = advisory.remarks.filter((r) => r.itemId === prompt.itemId);
  const marks = advisory.speechMarks.filter((m) => m.itemKey === prompt.itemId);
  const [open, setOpen] = useState(
    () => first || remarks.length > 0 || marks.some((m) => m.result !== 'yes'),
  );
  const [exampleShown, setExampleShown] = useState(false);

  if (prompt.status === 'unclear') {
    return (
      <article className={CARD} aria-label={title}>
        <div className="flex items-baseline gap-3">
          <h3 className="min-w-0 flex-1 text-[15px] font-bold">{title}</h3>
          <span className="text-[13px] text-(--ssz-text-secondary)">{t('noScore')}</span>
        </div>
        {screen.renderTake(prompt.itemId)}
        <p className="text-[13px] leading-relaxed">
          <b>{t('notMadeOutTitle')}.</b> {t('unclearBody')}
        </p>
        {screen.onRedo !== undefined && (
          <button type="button" className={BUTTON} onClick={screen.onRedo}>
            {t('recordAgain')}
          </button>
        )}
      </article>
    );
  }

  return (
    <article className={CARD} aria-label={title}>
      <div className="flex items-baseline gap-3">
        <h3 className="min-w-0 flex-1 text-[15px] font-bold">{title}</h3>
        {prompt.points !== null && prompt.max !== null && (
          <span className="text-[13px] font-semibold tabular-nums">
            {t('promptPoints', { points: prompt.points, max: prompt.max })}
          </span>
        )}
      </div>

      {!open &&
        marks.map((mark) => (
          <p key={mark.index} className="flex flex-wrap gap-x-3 text-[13px]">
            <span className="min-w-0 flex-1">
              {names.get(mark.taskKey) ?? t('task')}
              <span className="sr-only">: {resultLabel(mark.result)}</span>
            </span>
            <span aria-hidden>
              <MarkResult result={mark.result} />
            </span>
          </p>
        ))}

      {open && (
        <div id={bodyId} className="flex flex-col gap-3">
          {own?.partner != null && (
            <p className="text-[14px]" style={{ fontFamily: READING }}>
              <b>{t('partner')}</b> {own.partner}
            </p>
          )}
          {screen.renderTake(prompt.itemId)}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-(--ssz-text-muted)">
              {t('heard')}
            </p>
            <p className="text-[15px] leading-relaxed" style={{ fontFamily: READING }}>
              {prompt.words.map((word, i) => (
                <span key={i}>
                  {i > 0 && ' '}
                  {word.agreed ? (
                    word.text
                  ) : (
                    <span className={`${UNSURE} text-(--ssz-text-secondary)`}>{word.text}</span>
                  )}
                </span>
              ))}
            </p>
          </div>

          {marks.map((mark) => (
            <SpeechMarkBox
              key={mark.index}
              mark={mark}
              name={names.get(mark.taskKey) ?? null}
              dispute={dispute}
            />
          ))}

          {remarks.map((remark) => (
            <div
              key={remark.index}
              className="flex flex-col gap-1 rounded-[9px] border border-(--ssz-border-default) px-3 py-2"
            >
              <p className="text-[11px] uppercase tracking-wide text-(--ssz-text-muted)">
                {aspectName(tr, remark.aspect)}
              </p>
              {remark.fragment !== null && (
                <p className="text-[14px] leading-relaxed" style={{ fontFamily: READING }}>
                  {remark.suggestion !== null ? (
                    <>
                      <s className="decoration-(--ssz-feedback-no-fg)">{remark.fragment}</s>
                      {' → '}
                      <b>{remark.suggestion}</b>
                    </>
                  ) : (
                    remark.fragment
                  )}
                </p>
              )}
              <p className="text-[13px] leading-relaxed">{remark.comment}</p>
              <RemarkDispute remark={remark} rated={rated} spoken dispute={dispute} />
            </div>
          ))}
          {remarks.length === 0 && <p className="text-[13px]">{t('noRemarks')}</p>}

          <div className="flex flex-wrap items-center gap-x-4 text-[12.5px] text-(--ssz-text-secondary)">
            {prompt.marks.map((mark) => {
              const criterion = speech.criteria.find((c) => c.id === mark.criterionId);
              if (criterion === undefined) return null;
              return (
                <span key={mark.criterionId}>
                  {criterion.weight === 2
                    ? t('criterionTwice', { name: criterion.name, mark: mark.mark })
                    : t('criterion', { name: criterion.name, mark: mark.mark })}
                </span>
              );
            })}
            {example !== null && (
              <button
                type="button"
                className={QUIET_BUTTON}
                aria-expanded={exampleShown}
                onClick={() => setExampleShown((v) => !v)}
              >
                {t('example')}
              </button>
            )}
          </div>
          {exampleShown && example !== null && (
            <p className="whitespace-pre-wrap text-[14px]" style={{ fontFamily: READING }}>
              {example}
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        className={`${QUIET_BUTTON} font-semibold`}
        aria-expanded={open}
        {...(open ? { 'aria-controls': bodyId } : {})}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? t('collapse') : t('expand')}
      </button>
    </article>
  );
}

/** The aspects a live answer's remarks may name; anything else reads under its own code. */
function aspectName(
  t: ReturnType<typeof useTranslations<'Review.aiReview'>>,
  aspect: string,
): string {
  if (aspect === 'grammar') return t('aspect.grammar');
  if (aspect === 'order') return t('aspect.order');
  if (aspect === 'lexis') return t('aspect.lexis');
  if (aspect === 'register') return t('aspect.register');
  return aspect;
}
