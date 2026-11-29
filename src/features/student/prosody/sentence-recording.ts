import { parsePrecheckResult, type PrecheckResult } from '@/features/student/precheck';

/** Why a sentence (or a trainer's word, plan 95) got no remarks. */
export type SentenceLine =
  | 'failed'
  | 'notReady'
  | 'inaudible'
  /** No voice in the take once its silence was cut (plan 95, step 13a). */
  | 'silent'
  | 'tryLimit'
  | 'closed'
  | 'unsupported';

/** The reading of the engine's `sentence-checks` answer — the trainer's word tries use it. */
export type SentenceAnswer =
  | { kind: 'heard'; result: PrecheckResult }
  | { kind: 'line'; line: SentenceLine };

/**
 * The engine's answer for a sentence (`status` ok / refused / failed) as the screen reads it.
 * The words and remarks go through the rehearsal's parser — the same shape, the same silence
 * for what cannot be read in full.
 */
export function answerOf(raw: unknown): SentenceAnswer {
  const body = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  if (body.status === 'refused') {
    switch (body.reason) {
      case 'attempt_limit':
        return { kind: 'line', line: 'tryLimit' };
      case 'language_not_supported':
        return { kind: 'line', line: 'unsupported' };
      case 'no_speech':
        return { kind: 'line', line: 'silent' };
      case 'pool_empty': {
        const result = parsePrecheckResult({ ai: { status: 'refused', reason: 'pool_empty' } });
        return result === null ? { kind: 'line', line: 'failed' } : { kind: 'heard', result };
      }
      default:
        return { kind: 'line', line: 'failed' };
    }
  }
  if (body.status === 'failed') {
    const code = body.errorCode;
    if (code === 'recording_inaudible') return { kind: 'line', line: 'inaudible' };
    if (code === 'recording_not_ready' || code === 'recording_missing') {
      return { kind: 'line', line: 'notReady' };
    }
    return { kind: 'line', line: 'failed' };
  }
  const result = parsePrecheckResult({ ai: { status: body.status }, feedback: body.feedback });
  return result === null || result.feedback === null
    ? { kind: 'line', line: 'failed' }
    : { kind: 'heard', result };
}
