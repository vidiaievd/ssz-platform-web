import type { LearnerKey, LearnerKeyCriterion, ReadAloudKey, SelfRating } from './types';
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
