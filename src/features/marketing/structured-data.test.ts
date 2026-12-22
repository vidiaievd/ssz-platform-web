import { describe, expect, it } from 'vitest';

import { PLANS } from './pricing';
import { courseData, courseListData, jsonLdString, offersData } from './structured-data';

type Product = { name: string; offers: { price: number } };

describe('structured data (spec 20 §6)', () => {
  it('offers the free plans only (OQ-175)', () => {
    const data = offersData(
      (['free', 'plus', 'start', 'tutor', 'largeSchool'] as const).map((id) => ({
        plan: PLANS[id],
        name: id,
        description: id,
      })),
      'nb',
      '/nb/og/pricing',
    ) as { '@graph': Product[] };

    expect(data['@graph'].map((product) => product.name)).toEqual(['free', 'start']);
    expect(data['@graph'].map((product) => product.offers.price)).toEqual([0, 0]);
  });

  it('names a course by its slug, else by its id, and lists nothing for an empty catalogue', () => {
    const course = {
      id: 'c1',
      slug: null,
      title: 'Norsk',
      targetLanguage: 'nb',
      difficultyLevel: 'B1',
    };
    expect(courseData(course, 'uk', 'Site')).toMatchObject({
      url: expect.stringMatching(/\/uk\/catalogue\/c1$/),
      description: 'Norsk',
    });
    expect(courseListData([], 'uk')).toBeNull();
  });

  it('cannot be closed early by a title', () => {
    expect(jsonLdString({ name: '</script>' })).not.toContain('</script>');
  });
});
