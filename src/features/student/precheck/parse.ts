import type {
  Feedback,
  FeedbackAtom,
  FeedbackItem,
  FeedbackKind,
  FeedbackPhoneme,
  FeedbackWord,
  PrecheckAi,
  PrecheckRemaining,
  PrecheckResult,
  ReadingPrompt,
} from './types';

/**
 * Silence instead of invention (plan 48 §6.4): an answer this file cannot read in full is no
 * answer at all. Fields are copied one by one, so nothing added upstream reaches the screen.
 */

const KINDS: readonly string[] = [
  'grammar',
  'lexis',
  'spelling',
  'pronunciation',
  'fluency',
  'content',
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function stringOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

/** Null unless all four fields are readable: half a rule is no rule to offer. */
function parseAtom(raw: unknown): FeedbackAtom | null {
  if (!isRecord(raw) || raw.atomType !== 'grammar_rule_atom') return null;
  if (typeof raw.atomId !== 'string') return null;
  if (raw.status !== 'in_queue' && raw.status !== 'covered') return null;
  if (typeof raw.ruleTitle !== 'string' || typeof raw.title !== 'string') return null;
  return { atomId: raw.atomId, status: raw.status, ruleTitle: raw.ruleTitle, title: raw.title };
}

/** A sound atom's natural key (`nb:kj`, plan 86): anything else is no card to open. */
const SOUND_ATOM = /^[a-z]{2,3}:[a-z0-9_]+$/;
function parseSoundAtom(raw: unknown): string | null {
  if (!isRecord(raw) || raw.atomType !== 'sound' || typeof raw.atomId !== 'string') return null;
  return SOUND_ATOM.test(raw.atomId) ? raw.atomId : null;
}

function isTime(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/** A word's sounds in order; one unreadable — none at all, never half a word marked. */
function parsePhonemes(raw: unknown): FeedbackPhoneme[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FeedbackPhoneme[] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.symbol !== 'string') return null;
    out.push({
      symbol: entry.symbol,
      accuracy: typeof entry.accuracy === 'number' ? entry.accuracy : null,
      startMs: isTime(entry.startMs) ? entry.startMs : null,
      durationMs: isTime(entry.durationMs) ? entry.durationMs : null,
      syllable: isTime(entry.syllable) && Number.isInteger(entry.syllable) ? entry.syllable : null,
      atomRef: typeof entry.atomRef === 'string' && SOUND_ATOM.test(entry.atomRef) ? entry.atomRef : null,
    });
  }
  return out;
}

function parseFeedback(raw: unknown): Feedback | null {
  if (!isRecord(raw) || typeof raw.summary !== 'string' || !Array.isArray(raw.items)) return null;
  const items: FeedbackItem[] = [];
  for (const entry of raw.items) {
    if (!isRecord(entry) || typeof entry.explanation !== 'string') continue;
    if (!KINDS.includes(String(entry.kind))) continue;
    items.push({
      kind: entry.kind as FeedbackKind,
      original: stringOrNull(entry.original),
      suggestion: stringOrNull(entry.suggestion),
      explanation: entry.explanation,
      severity: entry.severity === 'major' ? 'major' : 'minor',
      atom: parseAtom(entry.atomRef),
      soundAtomId: parseSoundAtom(entry.atomRef),
    });
  }
  const words: FeedbackWord[] = [];
  for (const entry of Array.isArray(raw.words) ? raw.words : []) {
    if (!isRecord(entry) || typeof entry.text !== 'string') continue;
    const word: FeedbackWord = {
      text: entry.text,
      passageIndex: typeof entry.passageIndex === 'number' ? entry.passageIndex : null,
      accuracy: typeof entry.accuracy === 'number' ? entry.accuracy : null,
    };
    if (isTime(entry.startMs) && isTime(entry.endMs) && entry.endMs >= entry.startMs) {
      word.startMs = entry.startMs;
      word.endMs = entry.endMs;
    }
    const phonemes = parsePhonemes(entry.phonemes);
    if (phonemes !== null) word.phonemes = phonemes;
    words.push(word);
  }
  return { summary: raw.summary, items, words };
}

function parseAi(raw: unknown): PrecheckAi | null {
  if (!isRecord(raw)) return null;
  switch (raw.status) {
    case 'ok':
      return { status: 'ok' };
    case 'refused':
      return {
        status: 'refused',
        reason: typeof raw.reason === 'string' ? raw.reason : 'unknown',
        ...(typeof raw.detail === 'string' ? { detail: raw.detail } : {}),
        ...(typeof raw.periodEnd === 'string' && !Number.isNaN(Date.parse(raw.periodEnd))
          ? { periodEnd: raw.periodEnd }
          : {}),
      };
    case 'failed':
      return {
        status: 'failed',
        errorCode: typeof raw.errorCode === 'string' ? raw.errorCode : 'unknown',
      };
    case 'not_asked':
      return {
        status: 'not_asked',
        reason: typeof raw.reason === 'string' ? raw.reason : 'unknown',
      };
    default:
      return null;
  }
}

function parseRemaining(raw: unknown): PrecheckRemaining | null {
  if (!isRecord(raw)) return null;
  const count = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : null;
  return { exercise: count(raw.exercise), learnerChecksApprox: count(raw.learnerChecksApprox) };
}

function parseReading(raw: unknown): PrecheckResult['reading'] {
  if (!isRecord(raw) || typeof raw.passPercent !== 'number' || !Array.isArray(raw.prompts)) {
    return null;
  }
  const prompts: ReadingPrompt[] = [];
  for (const entry of raw.prompts) {
    if (!isRecord(entry) || typeof entry.itemId !== 'string') continue;
    if (typeof entry.percent !== 'number') continue;
    prompts.push({ itemId: entry.itemId, percent: entry.percent, passed: entry.passed === true });
  }
  return { passPercent: raw.passPercent, prompts };
}

/** Null when the answer is not a check result this app can read. */
export function parsePrecheckResult(raw: unknown): PrecheckResult | null {
  if (!isRecord(raw)) return null;
  const ai = parseAi(raw.ai);
  if (ai === null) return null;
  return {
    courseId: stringOrNull(raw.courseId),
    selfCheck: raw.selfCheck ?? null,
    ai,
    feedback: ai.status === 'ok' ? parseFeedback(raw.feedback) : null,
    reading: parseReading(raw.reading),
    remaining: parseRemaining(raw.remaining),
  };
}
