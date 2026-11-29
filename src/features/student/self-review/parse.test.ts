import { describe, expect, it } from 'vitest';

import { readLearnerKey, readSelfRating } from './parse';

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
