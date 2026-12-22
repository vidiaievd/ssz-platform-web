import { beforeEach, describe, expect, it, vi } from 'vitest';

const listPublicSchools = vi.fn();
vi.mock('@/features/discovery/api/get-schools.server', () => ({
  listPublicSchools: () => listPublicSchools(),
}));

const readPublicCourses = vi.fn();
vi.mock('@/features/marketing/components/course-cards', () => ({
  readPublicCourses: () => readPublicCourses(),
}));

import { MARKETING_ROUTES } from '@/features/marketing/routes';
import { LOCALES } from '@/lib/i18n/config';
import { localePath, siteUrl } from '@/lib/seo';

import sitemap from './sitemap';

describe('sitemap', () => {
  beforeEach(() => {
    listPublicSchools.mockReset();
    readPublicCourses.mockReset();
    readPublicCourses.mockResolvedValue([]);
  });

  it('lists every page of the public site in every locale, with hreflang alternates', async () => {
    listPublicSchools.mockResolvedValue([]);
    const entries = await sitemap();
    const urls = new Set(entries.map((entry) => entry.url));
    const origin = siteUrl().origin;

    for (const path of Object.values(MARKETING_ROUTES)) {
      for (const locale of LOCALES) {
        expect(urls).toContain(origin + localePath(locale, path));
      }
    }
    expect(entries).toHaveLength(Object.keys(MARKETING_ROUTES).length * LOCALES.length);
    const pricing = entries.find((entry) => entry.url === `${origin}/nb/pricing`);
    expect(pricing?.alternates?.languages).toMatchObject({
      en: `${origin}/en/pricing`,
      'x-default': `${origin}/en/pricing`,
    });
  });

  it('keeps the site pages when the school directory cannot be read', async () => {
    listPublicSchools.mockRejectedValue(new Error('organization-service down'));
    const entries = await sitemap();
    expect(entries).toHaveLength(Object.keys(MARKETING_ROUTES).length * LOCALES.length);
  });

  it('adds the page of each public course, by slug or else by id', async () => {
    listPublicSchools.mockResolvedValue([]);
    readPublicCourses.mockResolvedValue([
      { id: 'c1', slug: 'norsk-it' },
      { id: 'c2', slug: null },
    ]);
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain(`${siteUrl().origin}/ru/catalogue/norsk-it`);
    expect(urls).toContain(`${siteUrl().origin}/nb/catalogue/c2`);
  });

  it('adds the public page of each school', async () => {
    listPublicSchools.mockResolvedValue([{ schoolSlug: 'nordick' }]);
    const entries = await sitemap();
    expect(entries.map((entry) => entry.url)).toContain(`${siteUrl().origin}/uk/s/nordick`);
  });
});
