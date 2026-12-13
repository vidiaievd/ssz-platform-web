import { describe, expect, it } from 'vitest';

import { parseItems, parseResult, parseSession, parseStart, parseTake } from './parse';

const SESSION = {
  attemptId: 'a1',
  resumed: false,
  expiresAt: '2099-01-01T00:00:00.000Z',
  language: 'nb',
  basis: 'chosen',
  phase: 'drill',
  doneReason: null,
  takes: 1,
  maxTakes: 10,
  takeIndex: 1,
  sounds: [{ atomId: 'nb:kj', family: 'kj', status: 'open' }],
  diagnostic: null,
  step: {
    phase: 'drill',
    atomId: 'nb:kj',
    family: 'kj',
    elementIndex: 0,
    element: { kind: 'word', word: 'kino' },
    say: 'kino',
    sentence: 'Nå sier jeg kino igjen.',
    fails: 0,
  },
};

describe('parseSession', () => {
  it('reads a drill step', () => {
    const s = parseSession(SESSION);
    expect(s?.step).toMatchObject({ phase: 'drill', element: { kind: 'word', word: 'kino' }, say: 'kino' });
    expect(s?.takeIndex).toBe(1);
  });

  it('reads a pair and a phrase', () => {
    const at = (element: unknown) => parseSession({ ...SESSION, step: { ...SESSION.step, element, say: null } })?.step;
    expect(at({ kind: 'pair', words: ['kjenne', 'skjenne'], judged: [0] })).toMatchObject({
      element: { kind: 'pair', words: ['kjenne', 'skjenne'], judged: [0] },
    });
    expect(at({ kind: 'phrase', text: 'Jeg kjøper kjeks.', carriers: [] })).toMatchObject({
      element: { kind: 'phrase', text: 'Jeg kjøper kjeks.' },
    });
  });

  it('reads whether the take is framed; an engine before Ф5 framed every word and no line (plan 91, F1)', () => {
    const at = (step: object) => parseSession({ ...SESSION, step: { ...SESSION.step, ...step } })?.step;
    expect(at({ framed: false, sentence: 'kino' })).toMatchObject({ framed: false, sentence: 'kino' });
    expect(at({ framed: true })).toMatchObject({ framed: true });
    expect(at({})).toMatchObject({ framed: true });
    expect(at({ element: { kind: 'phrase', text: 'Jeg er på kino.', carriers: [] }, say: null })).toMatchObject({ framed: false });
    const diagnostic = { phase: 'diagnostic', atomId: 'nb:kj', family: 'kj', index: 0, total: 8, word: 'kyss', sentence: 'kyss' };
    expect(parseSession({ ...SESSION, phase: 'diagnostic', step: { ...diagnostic, framed: false } })?.step).toMatchObject({ framed: false });
    expect(parseSession({ ...SESSION, phase: 'diagnostic', step: diagnostic })?.step).toMatchObject({ framed: true });
  });

  it('is silent about a live session with no readable step', () => {
    expect(parseSession({ ...SESSION, step: null })).toBeNull();
    expect(parseSession({ ...SESSION, step: { ...SESSION.step, element: { kind: 'x' } } })).toBeNull();
  });

  it('accepts a finished session without a step', () => {
    expect(parseSession({ ...SESSION, phase: 'done', doneReason: 'finished', step: null })).toMatchObject({
      phase: 'done',
      doneReason: 'finished',
      step: null,
    });
  });

  it('refuses a body that is not a session', () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession({ ...SESSION, takeIndex: 'x' })).toBeNull();
  });
});

describe('parseStart', () => {
  it('turns the budget credits into numbers', () => {
    const r = parseStart({
      ...SESSION,
      budget: { payer: 'learner', metered: true, remainingCredits: '12.500000', estimatedCredits: '15.000000' },
    });
    expect(r?.budget).toEqual({ payer: 'learner', metered: true, remainingCredits: 12.5, estimatedCredits: 15 });
  });

  it('allows a missing budget', () => {
    expect(parseStart({ ...SESSION, budget: null })?.budget).toBeNull();
  });
});

describe('parseItems', () => {
  it('reads clips and the instruction, dropping unreadable clips', () => {
    const r = parseItems({
      session: SESSION,
      clips: [{ word: 'kino', url: 'https://x/a.mp3', mimeType: 'audio/mpeg' }, { word: 'bad' }],
      instruction: { atomId: 'nb:kj', title: 'kj', howTo: 'Tongue up', drill: null, commonError: 'sj', ukNote: null },
    });
    expect(r?.clips).toHaveLength(1);
    expect(r?.instruction).toMatchObject({ howTo: 'Tongue up', commonError: 'sj' });
  });

  it('has no instruction in the diagnostic', () => {
    expect(parseItems({ session: SESSION, clips: [], instruction: null })?.instruction).toBeNull();
  });
});

describe('parseTake', () => {
  const take = (over: object) => ({
    outcome: 'judged',
    reason: null,
    verdict: { measured: true, passed: false, key: 'KJ:major' },
    feedback: null,
    toneme: null,
    events: [{ kind: 'retry', atomId: 'nb:kj' }, { kind: 'bogus' }],
    session: SESSION,
    ...over,
  });

  it('reads the verdict and keeps only known events', () => {
    const r = parseTake(take({}));
    expect(r?.verdict).toEqual({ measured: true, passed: false, key: 'KJ:major', unmeasured: null });
    expect(r?.events).toEqual([{ kind: 'retry', atomId: 'nb:kj' }]);
  });

  it('reads why nothing was measured, and a word the session left (1.8-123)', () => {
    const r = parseTake(
      take({
        verdict: { measured: false, passed: null, key: null, unmeasured: 'quiet' },
        events: [
          { kind: 'element_skipped', atomId: 'nb:tone', reason: 'melody_unclear' },
          { kind: 'element_skipped', atomId: 'nb:tone', reason: 'shouting' },
        ],
      }),
    );
    expect(r?.verdict).toEqual({ measured: false, passed: null, key: null, unmeasured: 'quiet' });
    expect(r?.events).toEqual([
      { kind: 'element_skipped', atomId: 'nb:tone', reason: 'melody_unclear' },
      { kind: 'element_skipped', atomId: 'nb:tone', reason: null },
    ]);
    expect(parseTake(take({ verdict: { measured: false, unmeasured: 'loud' } }))?.verdict?.unmeasured).toBeNull();
  });

  it('reads a word left because it cannot be checked (1.8-125)', () => {
    const r = parseTake(
      take({
        outcome: 'judged',
        reason: 'no_reference',
        verdict: { measured: false, passed: null, key: null, unmeasured: null },
        events: [{ kind: 'element_skipped', atomId: 'nb:tone', reason: 'no_reference' }],
      }),
    );
    expect(r?.verdict).toEqual({ measured: false, passed: null, key: null, unmeasured: null });
    expect(r?.events).toEqual([{ kind: 'element_skipped', atomId: 'nb:tone', reason: 'no_reference' }]);
  });

  it('keeps a skipped sound in the session (1.8-123)', () => {
    const r = parseTake(take({ session: { ...SESSION, sounds: [{ atomId: 'nb:tone', family: 'tone', status: 'skipped' }] } }));
    expect(r?.session.sounds).toEqual([{ atomId: 'nb:tone', family: 'tone', status: 'skipped' }]);
  });

  it('reads a toneme take with its syllables (П-25)', () => {
    const syllables = { labels: ['jen', 'te'], reference: ['down', 'up'], learner: ['level', 'up'] };
    const r = parseTake(take({ toneme: { tone: 2, verdict: 'like_reference', melody: { stepMs: 10 }, syllables } }));
    expect(r?.toneme).toEqual({ tone: 2, verdict: 'like_reference', syllables });
  });

  it('keeps the verdict line when the syllables are missing or of another shape', () => {
    const toneme = (syllables: unknown) => parseTake(take({ toneme: { tone: 1, verdict: 'unsure', syllables } }))?.toneme;
    expect(toneme(null)).toEqual({ tone: 1, verdict: 'unsure', syllables: null });
    expect(toneme(undefined)?.syllables).toBeNull();
    expect(toneme({ labels: null, reference: ['up'], learner: ['up', 'up'] })?.syllables).toBeNull();
    expect(toneme({ labels: null, reference: ['up', 'sideways'], learner: ['up', 'up'] })?.syllables).toBeNull();
  });

  it('draws the arrows without labels the server could not split', () => {
    const r = parseTake(
      take({ toneme: { tone: 2, verdict: 'other_tone', syllables: { labels: ['x'], reference: ['down', 'down'], learner: ['up', 'up'] } } }),
    );
    expect(r?.toneme?.syllables).toEqual({ labels: null, reference: ['down', 'down'], learner: ['up', 'up'] });
  });

  it('drops a toneme without a known tone', () => {
    expect(parseTake(take({ toneme: { tone: 3, verdict: 'x' } }))?.toneme).toBeNull();
  });

  it('reads the remarks of a sounds take', () => {
    const r = parseTake(take({ feedback: { summary: 'Close', items: [] } }));
    expect(r?.feedback?.summary).toBe('Close');
  });

  it('reads the take envelope, and drops one of another shape (1.8-107)', () => {
    expect(parseTake(take({ envelope: { stepMs: 20, levels: [0, 0.5, 1] } }))?.envelope).toEqual({
      stepMs: 20,
      levels: [0, 0.5, 1],
    });
    expect(parseTake(take({ envelope: { stepMs: 20, levels: [0, 'x'] } }))?.envelope).toBeNull();
    expect(parseTake(take({}))?.envelope).toBeNull();
  });

  it('refuses an unknown outcome', () => {
    expect(parseTake(take({ outcome: 'maybe' }))).toBeNull();
  });
});

describe('parseResult', () => {
  it('reads ratings and keeps null for a sound the session does not rate', () => {
    const r = parseResult({
      score: 50,
      doneReason: 'finished',
      sounds: [
        { atomId: 'nb:kj', status: 'passed', passes: 1, fails: 0, rating: 'GOOD' },
        { atomId: 'nb:sj', status: 'open', passes: 0, fails: 1, rating: null },
      ],
      diagnosticWeak: ['kj'],
      flagged: ['nb:r'],
    });
    expect(r?.sounds.map((s) => s.rating)).toEqual(['GOOD', null]);
    expect(r?.flagged).toEqual(['nb:r']);
  });
});
