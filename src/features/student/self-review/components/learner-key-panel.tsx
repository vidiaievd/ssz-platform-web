'use client';

import { useTranslations } from 'next-intl';

import type { LearnerKey, LearnerKeyCriterion } from '../types';

export interface LearnerKeyPanelProps {
  learnerKey: LearnerKey;
  /**
   * Whether the rubric is drawn. Off beside a verdict — the graded card already shows the
   * criteria with the marks the reviewer gave; on for work the learner rates themselves.
   */
  showRubric: boolean;
}

/**
 * The author's answer, as the learner compares their own with it (platform plan 91, 1a.4).
 * One panel for the six free-form templates; each draws only what its key carries.
 */
export function LearnerKeyPanel({ learnerKey, showRubric }: LearnerKeyPanelProps) {
  const t = useTranslations('ExerciseRunner.selfReview');

  return (
    <section
      aria-label={t('keyTitle')}
      className="rounded-xl border px-4 py-3"
      style={{ borderColor: 'var(--ssz-border-default)', background: 'var(--ssz-bg-surface)' }}
    >
      <h4 className="text-[12px] font-bold uppercase tracking-wide text-(--ssz-text-muted)">
        {t('keyTitle')}
      </h4>
      <div className="mt-2 flex flex-col gap-3 text-[13.5px] leading-relaxed text-(--ssz-text-primary)">
        <KeyBody learnerKey={learnerKey} showRubric={showRubric} />
      </div>
    </section>
  );
}

function KeyBody({ learnerKey, showRubric }: LearnerKeyPanelProps) {
  const t = useTranslations('ExerciseRunner.selfReview');

  switch (learnerKey.templateCode) {
    case 'writing_task': {
      const key = learnerKey as Extract<LearnerKey, { templateCode: 'writing_task' }>;
      return (
        <>
          {key.model !== null && (
            <p className="whitespace-pre-wrap" data-testid="key-model">
              {key.model}
            </p>
          )}
          {key.points.length > 0 && (
            <div>
              <p className="text-[12.5px] font-semibold text-(--ssz-text-secondary)">
                {t('points')}
              </p>
              <ul className="mt-1 list-disc pl-5">
                {key.points.map((p) => (
                  <li key={p.id}>
                    {p.text}
                    {p.required && (
                      <span className="ml-1 text-[12px] text-(--ssz-text-muted)">
                        {t('required')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {showRubric && key.rubric !== null && <Rubric rubric={key.rubric} />}
        </>
      );
    }

    case 'error_correction': {
      const key = learnerKey as Extract<LearnerKey, { templateCode: 'error_correction' }>;
      return (
        <ol className="flex flex-col gap-2.5">
          {key.items.map((item) => (
            <li key={item.id}>
              <p className="text-(--ssz-text-muted) line-through decoration-1">{item.wrong}</p>
              <p className="font-semibold">{item.corrected}</p>
              <Alternatives list={item.alternatives} />
              {item.fixes.some((f) => f.note.trim() !== '') && (
                <ul className="mt-1 flex flex-col gap-0.5 text-[12.5px] text-(--ssz-text-secondary)">
                  {item.fixes
                    .filter((f) => f.note.trim() !== '')
                    .map((f, i) => (
                      <li key={i}>
                        <span className="font-semibold">
                          {f.wrong} → {f.fix}
                        </span>
                        {' — '}
                        {f.note}
                      </li>
                    ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      );
    }

    case 'read_aloud': {
      const key = learnerKey as Extract<LearnerKey, { templateCode: 'read_aloud' }>;
      const shown = key.prompts.filter((p) => p.text !== undefined || p.model !== undefined);
      return (
        <>
          {shown.map((p) => (
            <div key={p.id}>
              {p.label.trim() !== '' && (
                <p className="text-[12.5px] font-semibold text-(--ssz-text-secondary)">{p.label}</p>
              )}
              <p className="whitespace-pre-wrap">{p.model ?? p.text}</p>
            </div>
          ))}
          {showRubric && key.rubric !== null && key.rubric.length > 0 && (
            <Rubric rubric={key.rubric} />
          )}
        </>
      );
    }

    case 'short_answer': {
      const key = learnerKey as Extract<LearnerKey, { templateCode: 'short_answer' }>;
      return (
        <ol className="flex flex-col gap-2.5">
          {key.questions.map((q) => (
            <li key={q.id}>
              {q.prompt.trim() !== '' && (
                <p className="text-[12.5px] text-(--ssz-text-secondary)">{q.prompt}</p>
              )}
              <p className="font-semibold">{q.model}</p>
              {q.why.trim() !== '' && (
                <p className="text-[12.5px] text-(--ssz-text-secondary)">{q.why}</p>
              )}
            </li>
          ))}
        </ol>
      );
    }

    default: {
      // translate_*
      const key = learnerKey as Extract<LearnerKey, { items: { source: string }[] }>;
      return (
        <ol className="flex flex-col gap-2.5">
          {key.items.map((item) => (
            <li key={item.id}>
              <p className="text-(--ssz-text-secondary)">{item.source}</p>
              <p className="font-semibold">{item.target}</p>
              <Alternatives list={item.alternatives} />
              {item.why !== null && (
                <p className="text-[12.5px] text-(--ssz-text-secondary)">{item.why}</p>
              )}
            </li>
          ))}
        </ol>
      );
    }
  }
}

function Alternatives({ list }: { list: string[] }) {
  const t = useTranslations('ExerciseRunner.selfReview');
  if (list.length === 0) return null;
  return (
    <p className="text-[12.5px] text-(--ssz-text-secondary)">
      {t('alsoRight')} {list.join(' · ')}
    </p>
  );
}

/** The criteria and their four levels — what «managed», «with gaps» and «missed» are read against. */
function Rubric({ rubric }: { rubric: LearnerKeyCriterion[] }) {
  const t = useTranslations('ExerciseRunner.selfReview');
  return (
    <details className="text-[12.5px]">
      <summary className="cursor-pointer font-semibold text-(--ssz-text-secondary)">
        {t('rubric')}
      </summary>
      <ul className="mt-2 flex flex-col gap-2">
        {rubric.map((c) => (
          <li key={c.id}>
            <p className="font-semibold text-(--ssz-text-primary)">{c.name}</p>
            {c.desc.trim() !== '' && <p className="text-(--ssz-text-secondary)">{c.desc}</p>}
            {/* Levels 0–3 as the kernel keeps them; the best first, each with its number. */}
            <ul className="mt-0.5 flex flex-col gap-0.5 text-(--ssz-text-secondary)">
              {[...c.levels]
                .map((level, score) => ({ level, score }))
                .reverse()
                .filter(({ level }) => level.trim() !== '')
                .map(({ level, score }) => (
                  <li key={score}>
                    <span className="font-semibold tabular-nums">{score}</span> — {level}
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </details>
  );
}
