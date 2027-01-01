import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { config } from '@/proxy';
import { BUBBLE_PATH, DOT_PATH, LETTER_PATH, LOGO_COLORS, MARK_VIEW_BOX } from './logo-shapes';

// Only the matcher is read; the real one wants Next's own module resolution.
vi.mock('next-intl/middleware', () => ({ default: () => vi.fn() }));

describe('the logo', () => {
  it('is the same drawing on the page and in the tab', () => {
    const icon = readFileSync(join(process.cwd(), 'src/app/icon.svg'), 'utf8');
    for (const part of [
      BUBBLE_PATH,
      LETTER_PATH,
      DOT_PATH,
      MARK_VIEW_BOX,
      ...Object.values(LOGO_COLORS),
    ]) {
      expect(icon).toContain(part);
    }
  });

  // The locale middleware would redirect the files to /en/…, where nothing is.
  it('keeps the icon files out of the locale middleware', () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const path of ['/favicon.ico', '/icon.svg', '/apple-icon.png', '/brand/mark-512.png']) {
      expect(matcher.test(path), path).toBe(false);
    }
    expect(matcher.test('/en')).toBe(true);
  });
});
