'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { TheoryButton } from '@/features/pronunciation-theory';
import { Link } from '@/lib/i18n/navigation';
import { cn } from '@/lib/utils';

import { takeWord } from '../take-word';
import { useSoundNames } from '../use-sound-names';
import type { Refusal } from '../session-api';
import { syllableCount, syllablesOfWord } from '../syllables';
import { useWordClips, useWordReference } from '../use-word-clips';
import { useSoundSession, type TakeNotice, type TakeRecording } from '../use-sound-session';
import { useTakeRecorder, type TakeRecorder as TakeRecorderState } from '../use-take-recorder';
import { whyLine } from '../why-line';
import type { SessionBudget, SessionStep, SoundSession, StepEvent, TakeResult } from '../types';
import { ClipButtons } from './clip-buttons';
import { TakeComparison } from './take-comparison';
import { TakeRecorder } from './take-recorder';
import { ToneSyllablesChart } from './tone-syllables';

/** Only Norwegian is taught so far (plan 86 §0). */
const LANGUAGE = 'nb';

const buttonClass =
  'inline-flex items-center justify-center rounded-full bg-(--ssz-color-primary-600) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--ssz-color-primary-700) disabled:opacity-50';
const ghostClass =
  'inline-flex items-center justify-center rounded-full border border-(--ssz-border-strong) px-4 py-2 text-sm font-medium text-(--ssz-text-primary) hover:bg-(--ssz-bg-hover)';
const cardClass =
  'flex flex-col gap-4 rounded-(--ssz-radius-md) border border-(--ssz-border-default) bg-(--ssz-bg-subtle) p-5';

function lowBudget(b: SessionBudget | null): b is SessionBudget {
  return (
    b !== null &&
    b.payer === 'learner' &&
    b.metered &&
    b.remainingCredits !== null &&
    b.estimatedCredits !== null &&
    b.remainingCredits < b.estimatedCredits
  );
}

/** True while a refusal's `periodEnd` is still ahead: asking again only repeats it (1.8-143). */
function spentUntil(refusal: Refusal | null | undefined): Date | null {
  if (refusal?.code !== 'POOL_EMPTY' || !refusal.periodEnd) return null;
  const end = new Date(refusal.periodEnd);
  return end.getTime() > Date.now() ? end : null;
}

/** The refusal's one line; a spent pool names the day it renews, without the full stop ru / uk end the year with (the line brings its own). */
function useRefusalText(): (refusal: Refusal | null | undefined) => string {
  const t = useTranslations('Pronunciation.refused');
  const format = useFormatter();
  return (refusal) => {
    const code = refusal?.code;
    const end = spentUntil(refusal);
    if (end !== null) return t('POOL_EMPTY_UNTIL', { date: format.dateTime(end, { dateStyle: 'long' }).replace(/\.$/, '') });
    return code === 'SESSION_LIMIT' || code === 'POOL_EMPTY' || code === 'NOT_AVAILABLE' ? t(code) : t('generic');
  };
}

/** `atomId` — the learner chose a sound on its card; the session practises that one. */
export function PronunciationSession({ atomId }: { atomId?: string }) {
  const t = useTranslations('Pronunciation');
  const s = useSoundSession({ language: LANGUAGE });
  const { session } = s;
  const soundName = useSoundNames(atomId === undefined ? [] : [atomId]);
  const refusalText = useRefusalText();
  const recorder = useTakeRecorder({ onCapture: (c) => s.sendTake(c) });

  if (s.phase === 'idle' || s.phase === 'starting' || s.phase === 'refused') {
    const refusedCode = s.refusal?.code;
    const chosen = atomId !== undefined;
    const limitReached = s.phase === 'refused' && refusedCode === 'SESSION_LIMIT';
    const poolSpent = s.phase === 'refused' && spentUntil(s.refusal) !== null;
    // A start with a sound chosen may begin a new session; only without one does it go on with
    // the open session — and that is what is left to do once the day's sessions are spent.
    const continuing = s.resumable && (!chosen || limitReached);
    return (
      <section className={cardClass}>
        {!continuing && <p className="text-sm text-(--ssz-text-secondary)">{t('start.hint')}</p>}
        {chosen && !continuing && (
          <p className="text-sm font-medium text-(--ssz-text-primary)">{t('start.chosen', { sound: soundName(atomId) })}</p>
        )}
        {s.phase === 'refused' && (
          <p role="alert" className="text-sm font-medium text-(--ssz-text-primary)">
            {refusalText(s.refusal)}
          </p>
        )}
        {/* The day's sessions spent and none open: asking again only repeats the refusal. */}
        {!(limitReached && !continuing) && !(poolSpent && !continuing) && (
          <div>
            <button
              type="button"
              className={buttonClass}
              disabled={s.phase === 'starting'}
              onClick={() => {
                // The microphone opens with the session: the room is heard before the first take.
                void recorder.listen();
                void s.start(continuing ? undefined : atomId);
              }}
            >
              {s.phase === 'starting'
                ? t('start.starting')
                : continuing
                  ? t('start.resume')
                  : s.phase === 'refused'
                    ? t('refused.retry')
                    : chosen
                      ? t('start.trainSound', { sound: soundName(atomId) })
                      : t('start.begin')}
            </button>
          </div>
        )}
      </section>
    );
  }

  if (s.phase === 'broken') {
    return (
      <section className={cardClass} role="alert">
        <h2 className="text-base font-semibold text-(--ssz-text-primary)">{t('broken.title')}</h2>
        <p className="text-sm text-(--ssz-text-secondary)">{t('broken.body')}</p>
        <div className="flex gap-2">
          <button type="button" className={buttonClass} onClick={() => void s.reload()}>
            {t('broken.reload')}
          </button>
          <button type="button" className={ghostClass} onClick={s.reset}>
            {t('broken.restart')}
          </button>
        </div>
      </section>
    );
  }

  if (s.phase === 'result' && s.result !== null) {
    return <ResultCard result={s.result} again={s.againStatus} onAgain={() => void s.again(atomId)} />;
  }

  if (session === null) return null;

  return (
    <div className="flex flex-col gap-4">
      {lowBudget(s.budget) && (
        <p role="note" className="rounded-(--ssz-radius-sm) border border-(--ssz-border-strong) p-3 text-sm text-(--ssz-text-secondary)">
          {t('start.lowBudget', {
            remaining: Math.floor(s.budget.remainingCredits ?? 0),
            estimated: Math.round(s.budget.estimatedCredits ?? 0),
          })}
        </p>
      )}
      {s.budget?.payer === 'school' && session.takes === 0 && s.phase === 'step' && (
        <p className="text-xs text-(--ssz-text-muted)">{t('start.schoolPays')}</p>
      )}
      <Progress session={session} counted={s.phase === 'verdict' && s.heardOn !== null ? s.heardOn : session} />

      {(s.phase === 'step' || s.phase === 'sending') && session.step !== null && (
        <StepCard
          attemptId={session.attemptId}
          step={session.step}
          clips={s.clips}
          instruction={s.instruction}
          notice={s.notice}
          sending={s.phase === 'sending'}
          recorder={recorder}
        />
      )}

      {s.phase === 'verdict' && s.take !== null && (
        <VerdictCard
          take={s.take}
          attemptId={session.attemptId}
          recording={s.recording}
          framed={s.heardOn?.step?.framed ?? true}
          onNext={() => void s.next()}
          last={session.phase === 'done' || s.take.outcome === 'stopped'}
        />
      )}

      {(s.phase === 'ending' || s.phase === 'submitting') && (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-(--ssz-text-primary)">{t('ending.title')}</h2>
          <p className="text-sm text-(--ssz-text-secondary)">
            {session.doneReason === 'pool_empty' || session.doneReason === 'not_available'
              ? t('ending.stopped')
              : session.doneReason === 'take_limit'
                ? t('ending.take_limit')
                : t('ending.body')}
          </p>
          {s.refusal !== null && (
            <p role="alert" className="text-sm text-(--ssz-text-secondary)">
              {t('ending.retry')}
            </p>
          )}
          <div>
            <button type="button" className={buttonClass} disabled={s.phase === 'submitting'} onClick={() => void s.finish()}>
              {s.phase === 'submitting' ? t('ending.submitting') : t('ending.finish')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * The sounds as they stand now; the counter of the step on screen — on the verdict, the step the
 * take was about (`counted`), not the next one; once done, the takes made (plan 91, 1.8-40).
 */
function Progress({ session, counted }: { session: SoundSession; counted: SoundSession }) {
  const t = useTranslations('Pronunciation.progress');
  const ts = useTranslations('Pronunciation.status');
  const soundName = useSoundNames(session.sounds.map((s) => s.atomId));
  const step = counted.step;
  const line =
    step?.phase === 'diagnostic'
      ? t('diagnostic', { n: step.index + 1, total: step.total })
      : counted.phase === 'done'
        ? counted.takes > 0
          ? t('takes', { n: counted.takes, max: counted.maxTakes })
          : null
        : t('takes', { n: Math.min(counted.takes + 1, counted.maxTakes), max: counted.maxTakes });
  return (
    <div className="flex flex-col gap-2">
      {line !== null && (
        <p role="status" className="text-xs text-(--ssz-text-muted)">
          {line}
        </p>
      )}
      {session.sounds.length > 0 && (
        <ul aria-label={t('sounds')} className="flex flex-wrap gap-1.5">
          {session.sounds.map((sound) => (
            <li
              key={sound.atomId}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-xs',
                sound.status === 'open' && 'border-(--ssz-color-primary-500) bg-(--ssz-color-primary-50) font-semibold text-(--ssz-color-primary-700)',
                sound.status === 'passed' && 'border-(--ssz-text-accent) bg-(--ssz-bg-accent)',
                sound.status === 'failed' && 'border-dashed border-(--ssz-border-strong)',
                sound.status === 'pending' && 'border-(--ssz-border-default) text-(--ssz-text-muted)',
              )}
            >
              {soundName(sound.atomId)} · {ts(sound.status)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * A pair says what is asked (plan 91, Ф4 / F2): a length pair judges the long word only, so only it is asked;
 * a toneme pair asks both, toneme 1 first.
 */
export function isLengthPair(step: SessionStep): boolean {
  return step.phase === 'drill' && step.element.kind === 'pair' && step.element.judged.length === 1;
}

function promptOf(step: SessionStep): { key: 'sayWord' | 'sayLong' | 'sayPair' | 'sayPhrase'; target: string } {
  if (step.phase === 'diagnostic') return { key: 'sayWord', target: step.word };
  const e = step.element;
  if (e.kind === 'word') return { key: 'sayWord', target: e.word };
  if (e.kind === 'pair') {
    return isLengthPair(step)
      ? { key: 'sayLong', target: e.words[0] }
      : { key: 'sayPair', target: e.words.join('  /  ') };
  }
  return { key: 'sayPhrase', target: e.text };
}

const NOTICE_KEYS: readonly TakeNotice[] = ['uploadFailed', 'notReady', 'inaudible', 'tryAgain', 'stale'];

function StepCard({
  attemptId,
  step,
  clips,
  instruction,
  notice,
  sending,
  recorder,
}: {
  attemptId: string;
  step: SessionStep;
  clips: ReturnType<typeof useSoundSession>['clips'];
  instruction: ReturnType<typeof useSoundSession>['instruction'];
  notice: TakeNotice | null;
  sending: boolean;
  recorder: TakeRecorderState;
}) {
  const t = useTranslations('Pronunciation.step');
  const tn = useTranslations('Pronunciation.notice');
  const tc = useTranslations('Pronunciation.card');
  const { key, target } = promptOf(step);
  // «Слово» only for the word of this take: on a pair the other side is not said now (1.8-115).
  // A step said alone (every sound but the toneme, plan 91, Ф5 / F1) has the word alone as its clip already.
  const said = takeWord(step);
  const wordClips = useWordClips(attemptId, said === null || !step.framed ? [] : [said]);
  // The word cut into syllables as written, once the word alone says how many it has (plan 91, Ф4 / F3b).
  const aloneRef = useWordReference(attemptId, said);
  const count = aloneRef === null ? null : syllableCount(aloneRef.sounds);
  const syllables =
    said !== null && count !== null && !(step.phase === 'drill' && step.element.kind === 'pair')
      ? syllablesOfWord(said, count)
      : null;
  const speedIsLesson = step.family === 'vowel_length' || step.family === 'tone';
  const pairNow = step.phase === 'drill' && step.element.kind === 'pair' && !isLengthPair(step) ? step.say : null;
  const tonePair =
    step.phase === 'drill' && step.element.kind === 'pair' && !isLengthPair(step) ? step.element.words : null;
  const shortWord = step.phase === 'drill' && step.element.kind === 'pair' && isLengthPair(step) ? step.element.words[1] : null;
  const isPhrase = step.phase === 'drill' && step.element.kind === 'phrase';

  return (
    <section className={cardClass}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-bold tracking-[0.06em] text-(--ssz-text-muted) uppercase">{t(key)}</p>
        {/* The theory of this step's sound, over the step: closing it leaves the learner here (plan 91-pronunciation, Ф6 / T3). */}
        <TheoryButton atomId={instruction?.atomId ?? `${LANGUAGE}:${step.family}`} />
      </div>
      {tonePair !== null ? (
        <div className="flex flex-wrap gap-x-8 gap-y-2" data-testid="tone-pair">
          {tonePair.map((word, i) => (
            <p key={word} className="m-0 flex flex-col">
              <span lang="nb" className="text-3xl font-bold text-(--ssz-text-primary)">
                {word}
              </span>
              <span className="text-xs font-medium text-(--ssz-text-muted)">{t(i === 0 ? 'tone1' : 'tone2')}</span>
            </p>
          ))}
        </div>
      ) : (
        <p lang="nb" className="text-3xl font-bold text-(--ssz-text-primary)">
          {target}
        </p>
      )}
      {syllables !== null && (
        <p lang="nb" className="m-0 text-lg text-(--ssz-text-secondary)" data-testid="step-syllables">
          {syllables.join(' · ')}
        </p>
      )}
      {shortWord !== null && (
        <p className="text-sm text-(--ssz-text-secondary)" data-testid="short-word">
          {t('shortForCompare', { word: shortWord })}
        </p>
      )}
      {pairNow !== null && <p className="text-sm font-medium text-(--ssz-text-secondary)">{t('sayPairNow', { word: pairNow })}</p>}
      {/* The sound is said in the word alone, the toneme in its phrase — the screen says which (plan 91, Ф5 / F1). */}
      {step.framed ? (
        <p className="text-sm text-(--ssz-text-secondary)" data-testid="step-frame">
          {t('frame')}: <span lang="nb">{step.sentence}</span>
        </p>
      ) : (
        !isPhrase && (
          <p className="text-sm text-(--ssz-text-secondary)" data-testid="step-alone">
            {t('alone')}
          </p>
        )
      )}

      {!isPhrase && (
        <ClipButtons clips={clips} wordClips={wordClips} slowAllowed={!speedIsLesson} framed={step.framed} />
      )}

      {instruction !== null && (
        <details open className="rounded-(--ssz-radius-sm) border border-(--ssz-border-default) p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-(--ssz-text-primary)">{t('howTo')}</summary>
          <p className="mt-2">
            <Link
              href={`/student/pronunciation/sound/${encodeURIComponent(instruction.atomId)}`}
              target="_blank"
              className="text-xs text-(--ssz-text-accent) underline"
            >
              {tc('open')}
            </Link>
          </p>
          <p className="mt-2 text-(--ssz-text-secondary)">{instruction.howTo}</p>
          {instruction.drill !== null && (
            <p className="mt-2 text-(--ssz-text-secondary)">
              <span className="font-semibold">{t('drill')}: </span>
              {instruction.drill}
            </p>
          )}
          {instruction.commonError !== null && (
            <p className="mt-2 text-(--ssz-text-secondary)">
              <span className="font-semibold">{t('commonError')}: </span>
              {instruction.commonError}
            </p>
          )}
          {instruction.ukNote !== null && <p className="mt-2 text-(--ssz-text-secondary)">{instruction.ukNote}</p>}
        </details>
      )}

      {notice !== null && NOTICE_KEYS.includes(notice) && (
        <p role="alert" className="text-sm font-medium text-(--ssz-text-primary)">
          {tn(notice)}
        </p>
      )}

      <TakeRecorder sending={sending} recorder={recorder} />
    </section>
  );
}

type EventLine =
  | 'sound_passed'
  | 'sound_failed'
  | 'element_passed'
  | 'element_skipped'
  | 'word_unavailable'
  | 'side_passed'
  | 'diagnostic_done';

function eventLines(events: readonly StepEvent[]): EventLine[] {
  const lines: EventLine[] = [];
  for (const e of events) {
    // A word with no reference to check against (1.8-125) is said as such, not as «measured nothing twice».
    if (e.kind === 'element_skipped' && e.reason === 'no_reference') {
      lines.push('word_unavailable');
      continue;
    }
    if (
      e.kind === 'sound_passed' ||
      e.kind === 'sound_failed' ||
      e.kind === 'element_passed' ||
      e.kind === 'element_skipped' ||
      e.kind === 'side_passed' ||
      e.kind === 'diagnostic_done'
    ) {
      lines.push(e.kind);
    }
  }
  // One line is enough: the strongest news first — but a word left unmeasured is always said, so
  // the learner knows why the session moved on (plan 91, 1.8-123).
  const order = ['sound_failed', 'sound_passed', 'diagnostic_done', 'element_passed', 'side_passed'] as const;
  const best = order.find((k) => lines.includes(k));
  const skipped: EventLine[] = lines.includes('word_unavailable')
    ? ['word_unavailable']
    : lines.includes('element_skipped')
      ? ['element_skipped']
      : [];
  return best === undefined ? skipped : [...skipped, best];
}

function VerdictCard({
  take,
  attemptId,
  recording,
  framed,
  onNext,
  last,
}: {
  take: TakeResult;
  attemptId: string;
  recording: TakeRecording | null;
  /** The take was of a step in the carrier frame; false — the word alone, so «not heard» speaks of the word, not a phrase. */
  framed: boolean;
  onNext: () => void;
  last: boolean;
}) {
  const t = useTranslations('Pronunciation.verdict');
  // The toneme has its syllables; a phrase has no one word to set against the word alone.
  const word = take.toneme === null ? (recording?.word ?? null) : null;
  const reference = useWordReference(word === null ? null : attemptId, word);
  const te = useTranslations('Pronunciation.events');
  const v = take.verdict;
  const headline = v === null || !v.measured || v.passed === null ? 'unmeasured' : v.passed ? 'passed' : 'missed';
  const tone = take.toneme?.verdict;
  const toneKey = tone === 'like_reference' || tone === 'other_tone' || tone === 'unsure' ? tone : null;
  // Why nothing was measured (plan 91, 1.8-123, 1.8-155).
  const whyKey = whyLine(v, toneKey !== null, framed);

  return (
    <section className={cardClass} aria-live="polite">
      <h2 className="text-lg font-semibold text-(--ssz-text-primary)">{t(headline)}</h2>
      {toneKey !== null && <p className="text-sm text-(--ssz-text-secondary)">{t(`tone.${toneKey}`)}</p>}
      {whyKey !== null && <p className="text-sm text-(--ssz-text-secondary)">{t(`why.${whyKey}`)}</p>}
      {take.toneme?.syllables != null && <ToneSyllablesChart syllables={take.toneme.syllables} />}
      {word !== null && (
        <TakeComparison
          recording={recording}
          reference={reference}
          words={take.feedback?.words ?? []}
          envelope={take.envelope ?? null}
        />
      )}
      {take.feedback !== null && (take.feedback.summary !== '' || take.feedback.items.length > 0) && (
        <div className="flex flex-col gap-2 text-sm text-(--ssz-text-secondary)">
          {take.feedback.summary !== '' && <p>{take.feedback.summary}</p>}
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {take.feedback.items.map((item, i) => (
              <li key={i}>{item.explanation}</li>
            ))}
          </ul>
        </div>
      )}
      {eventLines(take.events).map((k) => (
        <p key={k} className="text-sm font-medium text-(--ssz-text-primary)">
          {te(k)}
        </p>
      ))}
      <div>
        <button type="button" className={buttonClass} onClick={onNext}>
          {last ? t('toEnd') : t('next')}
        </button>
      </div>
    </section>
  );
}

function ResultCard({
  result,
  again,
  onAgain,
}: {
  result: NonNullable<ReturnType<typeof useSoundSession>['result']>;
  again: { state: 'starting' } | { state: 'refused'; refusal: Refusal } | null;
  onAgain: () => void;
}) {
  const t = useTranslations('Pronunciation.result');
  const refusalText = useRefusalText();
  const refusal = again?.state === 'refused' ? again.refusal : null;
  const soundName = useSoundNames([...result.sounds.map((s) => s.atomId), ...result.diagnosticWeak]);
  return (
    <section className={cardClass}>
      <h2 className="text-lg font-semibold text-(--ssz-text-primary)">{t('title')}</h2>
      {result.sounds.length === 0 ? (
        <p className="text-sm text-(--ssz-text-secondary)">{t('empty')}</p>
      ) : (
        <>
          {/* No sound rated (every word was left unmeasured): «0 % passed» would read as a failure it was not. */}
          {result.score !== null && result.sounds.some((s) => s.rating !== null) && (
            <p className="text-sm text-(--ssz-text-secondary)">{t('score', { score: Math.round(result.score) })}</p>
          )}
          <ul className="flex flex-col gap-2">
            {result.sounds.map((s) => (
              <li key={s.atomId} className="flex items-center justify-between gap-3 rounded-(--ssz-radius-sm) border border-(--ssz-border-default) px-3 py-2 text-sm">
                <Link
                  href={`/student/pronunciation/sound/${encodeURIComponent(s.atomId)}`}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  {soundName(s.atomId)}
                </Link>
                <span className="text-(--ssz-text-muted)">
                  {t('passes', { n: s.passes })} · {t('fails', { n: s.fails })}
                </span>
                <span className="font-medium">{s.rating === null ? t('none') : t(s.rating)}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-(--ssz-text-muted)">{t('cardsNote')}</p>
        </>
      )}
      {result.diagnosticWeak.length > 0 && (
        <p className="text-sm text-(--ssz-text-secondary)">
          {t('weak')}: {result.diagnosticWeak.map(soundName).join(', ')}
        </p>
      )}
      {refusal?.code === 'SESSION_LIMIT' ? (
        // The day's sessions are spent (1.8-102): no button that can only be refused.
        <p role="alert" className="text-sm font-medium text-(--ssz-text-primary)">
          {t('dayDone')}
        </p>
      ) : (
        <>
          {refusal !== null && (
            <p role="alert" className="text-sm font-medium text-(--ssz-text-primary)">
              {refusalText(refusal)}
            </p>
          )}
          {spentUntil(refusal) === null && (
            <div>
              <button type="button" className={ghostClass} disabled={again?.state === 'starting'} onClick={onAgain}>
                {t('again')}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
