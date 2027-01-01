import type { AiReviewMark } from '@/features/student/ai-review/types';

import type {
  AdvisoryRemark,
  AdvisoryReview,
  AdvisorySpeech,
  AdvisorySpeechMark,
  AdvisorySpeechPrompt,
  AdvisoryStatus,
  LearnerKey,
  LearnerKeyCriterion,
  ReadAloudKey,
  SelfRating,
} from './types';
import { SELF_RATINGS } from './types';

/**
 * The engine's `key` as this screen can draw it, or null.
 *
 * Read, not trusted: the field is typed `object` in the engine's contract, and a shape this
 * screen does not know costs the key panel, never the result card around it. Rows that cannot
 * be read are dropped one by one; a key left with nothing to show is null.
 */
export function readLearnerKey(raw: unknown): LearnerKey | null {
  if (!isRecord(raw) || typeof raw.templateCode !== 'string') return null;
  const code = raw.templateCode;

  if (code === 'writing_task') {
    const model = nonEmpty(raw.model);
    const rubric = readRubric(raw.rubric);
    const points = arrayOf(raw.points, (p) =>
      typeof p.id === 'string' && typeof p.text === 'string'
        ? { id: p.id, text: p.text, required: p.required === true }
        : null,
    );
    if (model === null && (rubric === null || rubric.length === 0)) return null;
    return { templateCode: 'writing_task', model, points, rubric };
  }

  if (code === 'error_correction') {
    const items = arrayOf(raw.items, (item) =>
      typeof item.id === 'string' &&
      typeof item.wrong === 'string' &&
      typeof item.corrected === 'string'
        ? {
            id: item.id,
            wrong: item.wrong,
            corrected: item.corrected,
            alternatives: strings(item.alternatives),
            fixes: arrayOf(item.fixes, (f) =>
              typeof f.wrong === 'string' && typeof f.fix === 'string'
                ? {
                    wrong: f.wrong,
                    fix: f.fix,
                    type: typeof f.type === 'string' ? f.type : '',
                    note: typeof f.note === 'string' ? f.note : '',
                  }
                : null,
            ),
          }
        : null,
    );
    return items.length === 0 ? null : { templateCode: 'error_correction', items };
  }

  if (code.startsWith('translate_')) {
    const items = arrayOf(raw.items, (item) =>
      typeof item.id === 'string' &&
      typeof item.source === 'string' &&
      typeof item.target === 'string'
        ? {
            id: item.id,
            source: item.source,
            target: item.target,
            alternatives: strings(item.alternatives),
            why: nonEmpty(item.why),
          }
        : null,
    );
    return items.length === 0 ? null : { templateCode: code, items };
  }

  if (code === 'read_aloud') {
    const mode: ReadAloudKey['mode'] =
      raw.mode === 'monologue' || raw.mode === 'dialogue' ? raw.mode : 'read';
    const prompts = arrayOf(raw.prompts, (p) => {
      if (typeof p.id !== 'string') return null;
      const out: ReadAloudKey['prompts'][number] = {
        id: p.id,
        label: typeof p.label === 'string' ? p.label : '',
      };
      const text = nonEmpty(p.text);
      const model = nonEmpty(p.model);
      if (text !== null) out.text = text;
      if (model !== null) out.model = model;
      return out;
    });
    const rubric = readRubric(raw.rubric);
    const anyModel = prompts.some((p) => p.text !== undefined || p.model !== undefined);
    if (!anyModel && (rubric === null || rubric.length === 0)) return null;
    return { templateCode: 'read_aloud', mode, prompts, rubric };
  }

  if (code === 'short_answer') {
    const questions = arrayOf(raw.questions, (q) =>
      typeof q.id === 'string' && typeof q.model === 'string' && q.model.trim() !== ''
        ? {
            id: q.id,
            prompt: typeof q.prompt === 'string' ? q.prompt : '',
            model: q.model,
            why: typeof q.why === 'string' ? q.why : '',
          }
        : null,
    );
    return questions.length === 0 ? null : { templateCode: 'short_answer', questions };
  }

  return null;
}

export function readSelfRating(raw: unknown): SelfRating | null {
  return typeof raw === 'string' && (SELF_RATINGS as readonly string[]).includes(raw)
    ? (raw as SelfRating)
    : null;
}

const ADVISORY_STATUSES: readonly AdvisoryStatus[] = ['pending', 'ready', 'unavailable'];

/**
 * The engine's `advisory` on one attempt (plan 91, 1.8-91), or null when none was asked for or
 * its shape is unknown. Copied field by field, so nothing added upstream reaches the learner
 * by inheritance. A rating or remarks outside `ready` are dropped: only a ready review suggests.
 *
 * `criteria` names an essay's marks and puts them in rubric order — the attempt's frozen rubric,
 * or the author's rubric from the key; a mark whose criterion is not there keeps the name it
 * came with (the BFF's own, when the screen reads it back), else none.
 */
export function readAdvisory(
  raw: unknown,
  criteria: ReadonlyArray<{ id: string; name: string }> = [],
): AdvisoryReview | null {
  if (!isRecord(raw)) return null;
  const status = raw.status as AdvisoryStatus;
  if (!ADVISORY_STATUSES.includes(status)) return null;
  if (status !== 'ready') {
    return {
      status,
      suggestedRating: null,
      comment: null,
      remarks: [],
      marks: null,
      speech: null,
      speechMarks: [],
      availableAt: nonEmpty(raw.availableAt),
    };
  }

  // The index is the row's place in the engine's list, kept past rows this screen cannot read.
  const remarks = indexed<AdvisoryRemark>(raw.remarks, (r, index) =>
    typeof r.itemId === 'string' && typeof r.comment === 'string'
      ? {
          index,
          disputed: r.disputed === true,
          itemId: r.itemId,
          sentenceIndex: typeof r.sentenceIndex === 'number' ? r.sentenceIndex : 0,
          aspect: typeof r.aspect === 'string' ? r.aspect : '',
          fragment: nonEmpty(r.fragment),
          comment: r.comment,
          suggestion: nonEmpty(r.suggestion),
        }
      : null,
  );

  const position = new Map(criteria.map((c, i) => [c.id, i]));
  const marks = Array.isArray(raw.marks)
    ? arrayOf<AiReviewMark>(raw.marks, (m) =>
        typeof m.criterionId === 'string' &&
        (m.mark === 0 || m.mark === 1 || m.mark === 2 || m.mark === 3)
          ? {
              criterionId: m.criterionId,
              criterionName:
                criteria.find((c) => c.id === m.criterionId)?.name ?? nonEmpty(m.criterionName),
              mark: m.mark,
              reason: typeof m.reason === 'string' ? m.reason : '',
            }
          : null,
      ).sort(
        (a, b) =>
          // Unknown criteria last, in the order they came (Infinity − Infinity would be NaN).
          (position.get(a.criterionId) ?? criteria.length) -
          (position.get(b.criterionId) ?? criteria.length),
      )
    : null;

  return {
    status,
    suggestedRating: readSelfRating(raw.suggestedRating),
    comment: nonEmpty(raw.comment),
    remarks,
    marks,
    speech: readSpeech(raw.speech),
    speechMarks: indexed<AdvisorySpeechMark>(raw.speechMarks, (m, index) =>
      typeof m.taskKey === 'string' &&
      (m.result === 'yes' || m.result === 'partly' || m.result === 'no')
        ? {
            index,
            itemKey: nonEmpty(m.itemKey),
            taskKey: m.taskKey,
            result: m.result,
            reason: typeof m.reason === 'string' ? m.reason : '',
            disputed: m.disputed === true,
          }
        : null,
    ),
    availableAt: null,
  };
}

function readSpeech(raw: unknown): AdvisorySpeech | null {
  if (!isRecord(raw) || typeof raw.points !== 'number' || typeof raw.max !== 'number') return null;
  const prompts = arrayOf<AdvisorySpeechPrompt>(raw.prompts, (p) =>
    typeof p.itemId === 'string' && (p.status === 'reviewed' || p.status === 'unclear')
      ? {
          itemId: p.itemId,
          status: p.status,
          words: arrayOf(p.words, (w) =>
            typeof w.text === 'string' ? { text: w.text, agreed: w.agreed === true } : null,
          ),
          marks: arrayOf(p.marks, (m) =>
            typeof m.criterionId === 'string' &&
            (m.mark === 0 || m.mark === 1 || m.mark === 2 || m.mark === 3)
              ? { criterionId: m.criterionId, mark: m.mark as 0 | 1 | 2 | 3 }
              : null,
          ),
          points: typeof p.points === 'number' ? p.points : null,
          max: typeof p.max === 'number' ? p.max : null,
        }
      : null,
  );
  if (prompts.length === 0) return null;
  return {
    points: raw.points,
    max: raw.max,
    criteria: arrayOf(raw.criteria, (c) =>
      typeof c.id === 'string' && typeof c.name === 'string'
        ? {
            id: c.id,
            name: c.name,
            weight: c.weight === 2 ? (2 as const) : (1 as const),
            marked: c.marked === true,
          }
        : null,
    ),
    prompts,
  };
}

function indexed<T>(
  raw: unknown,
  read: (row: Record<string, unknown>, index: number) => T | null,
): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row: unknown, index) => {
    const value = isRecord(row) ? read(row, index) : null;
    return value === null ? [] : [value];
  });
}

function readRubric(raw: unknown): LearnerKeyCriterion[] | null {
  if (!Array.isArray(raw)) return null;
  return arrayOf(raw, (c) => {
    if (typeof c.id !== 'string' || typeof c.name !== 'string') return null;
    const levels = strings(c.levels);
    if (levels.length !== 4) return null;
    return {
      id: c.id,
      name: c.name,
      desc: typeof c.desc === 'string' ? c.desc : '',
      weight: c.weight === 2 ? 2 : 1,
      levels: levels as [string, string, string, string],
    };
  });
}

function arrayOf<T>(raw: unknown, read: (row: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  for (const row of raw) {
    if (!isRecord(row)) continue;
    const value = read(row);
    if (value !== null) out.push(value);
  }
  return out;
}

function strings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : [];
}

function nonEmpty(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() !== '' ? raw : null;
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}
