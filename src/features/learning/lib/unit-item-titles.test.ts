import { describe, expect, it } from 'vitest';

import type { UnitContentsItem, UnitContentsResult } from '../types';
import { withTemplateTitles } from './unit-item-titles';

const item = (over: Partial<UnitContentsItem>): UnitContentsItem => ({
  id: 'i',
  contentType: 'EXERCISE',
  contentId: 'c',
  title: null,
  templateCode: null,
  lessonKind: null,
  durationMinutes: null,
  xpReward: null,
  status: 'available',
  ...over,
});

const names: Record<string, string> = { match_pairs: 'Сопоставьте пары' };
const typeName = (code: string) => names[code] ?? null;

describe('withTemplateTitles', () => {
  it('names an untitled exercise by its template, in sections and ungrouped', () => {
    const contents: UnitContentsResult = {
      moduleId: 'm',
      moduleTitle: null,
      sections: [
        { id: 's', title: 'Øvelser', items: [item({ id: 'a', templateCode: 'match_pairs' })] },
      ],
      ungroupedItems: [item({ id: 'b', templateCode: 'match_pairs' })],
    };

    const result = withTemplateTitles(contents, typeName);

    expect(result.sections[0]!.items[0]!.title).toBe('Сопоставьте пары');
    expect(result.ungroupedItems[0]!.title).toBe('Сопоставьте пары');
  });

  it('keeps the author’s title, and an unknown template stays untitled', () => {
    const contents: UnitContentsResult = {
      moduleId: 'm',
      moduleTitle: null,
      sections: [
        {
          id: 's',
          title: 'Øvelser',
          items: [
            item({ id: 'a', title: 'Hvem bor hvor?', templateCode: 'match_pairs' }),
            item({ id: 'b', templateCode: 'brand_new' }),
            item({ id: 'c', contentType: 'LESSON', title: 'Å bo i Norge' }),
          ],
        },
      ],
      ungroupedItems: [],
    };

    const result = withTemplateTitles(contents, typeName);

    expect(result).toBe(contents);
    expect(result.sections[0]!.items.map((i) => i.title)).toEqual([
      'Hvem bor hvor?',
      null,
      'Å bo i Norge',
    ]);
  });
});
