import { describe, expect, it } from 'vitest';

import { readAdvisory, readLearnerKey, readSelfRating } from './parse';

describe('readLearnerKey', () => {
  it('reads a writing task key and drops unreadable rubric lines', () => {
    const key = readLearnerKey({
      templateCode: 'writing_task',
      model: 'Hei Kari!',
      points: [{ id: 'p1', text: 'Greet', required: true }, { id: 7 }],
      rubric: [
        { id: 'c1', name: 'Content', desc: '', weight: 2, levels: ['0', '1', '2', '3'] },
        { id: 'c2', name: 'Broken', levels: ['only one'] },
      ],
    });
    expect(key).toEqual({
      templateCode: 'writing_task',
      model: 'Hei Kari!',
      points: [{ id: 'p1', text: 'Greet', required: true }],
      rubric: [{ id: 'c1', name: 'Content', desc: '', weight: 2, levels: ['0', '1', '2', '3'] }],
    });
  });

  it('a writing task key with neither a model nor a rubric is no key', () => {
    expect(
      readLearnerKey({ templateCode: 'writing_task', model: ' ', points: [], rubric: null }),
    ).toBeNull();
  });

  it('reads translate keys by their prefix', () => {
    const key = readLearnerKey({
      templateCode: 'translate_to_target',
      items: [
        {
          id: 'i1',
          source: 'I live here',
          target: 'Jeg bor her',
          alternatives: ['Her bor jeg'],
          why: '',
        },
      ],
    });
    expect(key).toEqual({
      templateCode: 'translate_to_target',
      items: [
        {
          id: 'i1',
          source: 'I live here',
          target: 'Jeg bor her',
          alternatives: ['Her bor jeg'],
          why: null,
        },
      ],
    });
  });

  it('keeps read_aloud prompts without a model beside ones with it', () => {
    const key = readLearnerKey({
      templateCode: 'read_aloud',
      mode: 'monologue',
      prompts: [
        { id: 'r1', label: 'Fortell', model: 'Jeg heter Ola.' },
        { id: 'r2', label: 'Beskriv' },
      ],
      rubric: null,
    });
    expect(key).toEqual({
      templateCode: 'read_aloud',
      mode: 'monologue',
      prompts: [
        { id: 'r1', label: 'Fortell', model: 'Jeg heter Ola.' },
        { id: 'r2', label: 'Beskriv' },
      ],
      rubric: null,
    });
  });

  it('an unknown template or shape is no key', () => {
    expect(readLearnerKey(null)).toBeNull();
    expect(readLearnerKey({ templateCode: 'match_pairs' })).toBeNull();
    expect(readLearnerKey({ templateCode: 'error_correction', items: 'x' })).toBeNull();
  });
});

describe('readSelfRating', () => {
  it('accepts the three ratings only', () => {
    expect(readSelfRating('HARD')).toBe('HARD');
    expect(readSelfRating('EASY')).toBeNull();
    expect(readSelfRating(null)).toBeNull();
  });
});

describe('readAdvisory (plan 91, 1.8-91)', () => {
  it('none asked for, or a shape it does not know → null', () => {
    expect(readAdvisory(null)).toBeNull();
    expect(readAdvisory({ status: 'thinking' })).toBeNull();
  });

  it('outside `ready` nothing suggests, whatever came with it', () => {
    expect(
      readAdvisory({ status: 'pending', suggestedRating: 'GOOD', comment: 'x', remarks: [{}] }),
    ).toEqual({
      status: 'pending',
      suggestedRating: null,
      comment: null,
      remarks: [],
      marks: null,
      speech: null,
      speechMarks: [],
      availableAt: null,
    });
  });

  it('ready: copied field by field, marks named and put in rubric order', () => {
    const advisory = readAdvisory(
      {
        status: 'ready',
        suggestedRating: 'HARD',
        comment: 'Fine.',
        modelId: 'secret-model',
        remarks: [
          {
            itemId: 'i1',
            sentenceIndex: 1,
            aspect: 'grammar',
            fragment: 'har gå',
            comment: 'Participle.',
            suggestion: 'har gått',
            atomRef: { atomType: 'grammar_rule_atom', atomId: 'x' },
          },
          { itemId: 'i2', comment: 7 },
        ],
        marks: [
          { criterionId: 'c2', mark: 1, reason: 'Short.' },
          { criterionId: 'c1', mark: 3, reason: 'All points.' },
          { criterionId: 'c9', mark: 5, reason: 'Out of scale.' },
        ],
      },
      [
        { id: 'c1', name: 'Content' },
        { id: 'c2', name: 'Length' },
      ],
    );
    expect(advisory).toEqual({
      status: 'ready',
      suggestedRating: 'HARD',
      comment: 'Fine.',
      remarks: [
        {
          index: 0,
          disputed: false,
          itemId: 'i1',
          sentenceIndex: 1,
          aspect: 'grammar',
          fragment: 'har gå',
          comment: 'Participle.',
          suggestion: 'har gått',
        },
      ],
      marks: [
        { criterionId: 'c1', criterionName: 'Content', mark: 3, reason: 'All points.' },
        { criterionId: 'c2', criterionName: 'Length', mark: 1, reason: 'Short.' },
      ],
      speech: null,
      speechMarks: [],
      availableAt: null,
    });
    expect(JSON.stringify(advisory)).not.toContain('secret-model');
  });

  it('a mark the criteria do not know keeps the name it came with', () => {
    expect(
      readAdvisory({
        status: 'ready',
        suggestedRating: 'EASY',
        comment: null,
        remarks: [],
        marks: [{ criterionId: 'c1', criterionName: 'Content', mark: 2, reason: '' }],
      }),
    ).toMatchObject({ suggestedRating: null, marks: [{ criterionName: 'Content' }] });
  });
});
