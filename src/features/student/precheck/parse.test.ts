import { describe, expect, it } from 'vitest';

import { parsePrecheckResult } from './parse';

const ANSWER = {
  attemptId: 'att-1',
  templateCode: 'writing_task',
  selfCheck: null,
  ai: { status: 'ok' },
  feedback: {
    summary: 'Two slips.',
    items: [
      {
        kind: 'grammar',
        target: { span: [0, 3] },
        original: 'har gå',
        suggestion: null,
        explanation: 'Past participle after «har».',
        atomRef: null,
        severity: 'major',
        modelId: 'secret-model',
      },
      { kind: 'unheard-of', explanation: 'dropped' },
      { kind: 'lexis', explanation: 'minor by default' },
    ],
    words: [{ text: 'jeg', passageIndex: 0, accuracy: 91, phonemes: [] }, { nope: 1 }],
  },
  reading: null,
  remaining: { exercise: 2, learnerChecksApprox: null, learnerCredits: 4 },
};

describe('parsePrecheckResult', () => {
  it('copies the fields one by one, so nothing added upstream reaches the screen', () => {
    const result = parsePrecheckResult(ANSWER);

    expect(result?.feedback?.items[0]).toEqual({
      kind: 'grammar',
      original: 'har gå',
      suggestion: null,
      explanation: 'Past participle after «har».',
      severity: 'major',
      atom: null,
      soundAtomId: null,
    });
    expect(result?.remaining).toEqual({ exercise: 2, learnerChecksApprox: null });
  });

  it('drops an item it cannot read instead of failing the whole answer', () => {
    const result = parsePrecheckResult(ANSWER);

    expect(result?.feedback?.items.map((i) => i.kind)).toEqual(['grammar', 'lexis']);
    expect(result?.feedback?.items[1]?.severity).toBe('minor');
    expect(result?.feedback?.words).toEqual([
      { text: 'jeg', passageIndex: 0, accuracy: 91, phonemes: [] },
    ]);
  });

  it('keeps the feedback only when the model actually answered', () => {
    const refused = parsePrecheckResult({
      ...ANSWER,
      ai: { status: 'refused', reason: 'exercise_limit' },
    });
    expect(refused?.ai).toEqual({ status: 'refused', reason: 'exercise_limit' });
    expect(refused?.feedback).toBeNull();
  });

  it('keeps when a spent pool renews, and drops a date it cannot read (plan 96, step 5)', () => {
    const until = '2026-12-15T00:00:00.000Z';
    expect(
      parsePrecheckResult({
        ...ANSWER,
        ai: { status: 'refused', reason: 'pool_empty', periodEnd: until },
      })?.ai,
    ).toEqual({ status: 'refused', reason: 'pool_empty', periodEnd: until });
    expect(
      parsePrecheckResult({
        ...ANSWER,
        ai: { status: 'refused', reason: 'pool_empty', periodEnd: 'soon' },
      })?.ai,
    ).toEqual({ status: 'refused', reason: 'pool_empty' });
  });

  it('reads the share of each passage heard', () => {
    const result = parsePrecheckResult({
      ...ANSWER,
      reading: {
        passPercent: 80,
        prompts: [{ itemId: 'p1', percent: 90, passed: true, check: { ops: [] } }, { itemId: 3 }],
      },
    });
    expect(result?.reading).toEqual({
      passPercent: 80,
      prompts: [{ itemId: 'p1', percent: 90, passed: true }],
    });
  });

  it('is silent about an answer it cannot read', () => {
    expect(parsePrecheckResult(null)).toBeNull();
    expect(parsePrecheckResult({ ai: { status: 'mystery' } })).toBeNull();
    expect(parsePrecheckResult('nope')).toBeNull();
  });

  it('reads a rule only when all of it is readable', () => {
    const rule = {
      atomType: 'grammar_rule_atom',
      atomId: 'a1',
      status: 'in_queue',
      ruleTitle: 'Inversjon',
      title: 'V2',
    };
    const item = (atomRef: unknown) => ({
      kind: 'grammar',
      explanation: 'x',
      severity: 'minor',
      atomRef,
    });
    const result = parsePrecheckResult({
      ai: { status: 'ok' },
      courseId: 'c-1',
      feedback: {
        summary: 's',
        items: [
          item(rule),
          item({ ...rule, status: 'weird' }),
          item({ atomType: 'grammar_rule_atom', atomId: 'a2' }),
        ],
      },
    });
    expect(result?.courseId).toBe('c-1');
    expect(result?.feedback?.items.map((i) => i.atom)).toEqual([
      { atomId: 'a1', status: 'in_queue', ruleTitle: 'Inversjon', title: 'V2' },
      null,
      null,
    ]);
  });

  it('keeps a heard word’s time and its timed sounds (plan 95, step 3), and no half of them', () => {
    const words = (list: unknown[]) =>
      parsePrecheckResult({
        ai: { status: 'ok' },
        feedback: { summary: '', items: [], words: list },
      })?.feedback?.words;
    expect(
      words([
        {
          text: 'takk',
          accuracy: 54,
          startMs: 320,
          endMs: 780,
          phonemes: [
            { symbol: 't', accuracy: 90, startMs: 320, durationMs: 60, syllable: 0, atomRef: 'nb:kj' },
            { symbol: 'ɑ', accuracy: 41, syllable: -1, atomRef: 'not a card' },
          ],
        },
      ]),
    ).toEqual([
      {
        text: 'takk',
        passageIndex: null,
        accuracy: 54,
        startMs: 320,
        endMs: 780,
        phonemes: [
          { symbol: 't', accuracy: 90, startMs: 320, durationMs: 60, syllable: 0, atomRef: 'nb:kj' },
          { symbol: 'ɑ', accuracy: 41, startMs: null, durationMs: null, syllable: null, atomRef: null },
        ],
      },
    ]);
    expect(words([{ text: 'x', startMs: 500, endMs: 100, phonemes: [{ symbol: 1 }] }])).toEqual([
      { text: 'x', passageIndex: null, accuracy: null },
    ]);
  });

  it('keeps the sound a pronunciation remark is about, and nothing that is not a sound key', () => {
    const itemWith = (atomRef: unknown) =>
      parsePrecheckResult({
        ...ANSWER,
        feedback: {
          summary: '',
          items: [{ kind: 'pronunciation', explanation: 'u', atomRef }],
          words: [],
        },
      })?.feedback?.items[0];

    expect(itemWith({ atomType: 'sound', atomId: 'nb:uu', title: 'Norwegian u' })).toMatchObject({
      soundAtomId: 'nb:uu',
      atom: null,
    });
    expect(itemWith({ atomType: 'sound', atomId: 'nb:vowel_length' })?.soundAtomId).toBe(
      'nb:vowel_length',
    );
    expect(itemWith({ atomType: 'sound', atomId: '../../admin' })?.soundAtomId).toBeNull();
    expect(itemWith({ atomType: 'grammar_rule_atom', atomId: 'nb:uu' })?.soundAtomId).toBeNull();
    expect(itemWith(null)?.soundAtomId).toBeNull();
  });
});
