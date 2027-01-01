import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PRODUCT_SHOTS, SHOT_LOCALES, shotSrc, type ProductShotId } from './product-shots';

describe('product shots', () => {
  it('has every file of every screen marked as shot', () => {
    const missing = (Object.keys(PRODUCT_SHOTS) as ProductShotId[])
      .filter((id) => PRODUCT_SHOTS[id].shot)
      .flatMap((id) =>
        SHOT_LOCALES.flatMap((locale) =>
          (['light', 'dark'] as const).map((theme) => shotSrc(id, locale, theme)),
        ),
      )
      .filter((src) => !existsSync(path.join(process.cwd(), 'public', src)));
    expect(missing).toEqual([]);
  });

  it('shows the English screens to a locale without its own', () => {
    expect(shotSrc('myWords', 'uk', 'dark')).toBe('/marketing/shots/en/myWords-dark.webp');
    expect(shotSrc('myWords', 'nb', 'light')).toBe('/marketing/shots/nb/myWords-light.webp');
  });
});
