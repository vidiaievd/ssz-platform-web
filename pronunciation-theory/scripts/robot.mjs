// Robot check of the built theory pages (plan 91-pronunciation, Ф1, Ф6): for every language, every tab opens,
// every sound button has a sound and plays, pair quizzes answer, the consonant map switches, Onest is our own
// font, nothing is asked of another host, no console errors, no sideways scroll; screenshots at 1100 px
// light and 390 px dark (`?theme=` as the app passes it).
// Usage (from ssz-platform-web, after scripts/build.py):
//   node pronunciation-theory/scripts/robot.mjs <shots dir> [locale,locale] [tab,tab]
import { readFileSync } from 'node:fs';

import { chromium } from 'playwright';

const OUT = process.argv[2];
const LOCALES = process.argv[3]?.split(',') ?? ['ru', 'uk', 'nb', 'en'];
const ONLY = process.argv[4]?.split(',');
const ts = readFileSync(new URL('../../src/features/pronunciation-theory/version.ts', import.meta.url), 'utf8');
const VERSION = ts.match(/PRONUNCIATION_THEORY_VERSION = '([0-9a-f]+)'/)[1];
const DIR = new URL(`../../public/pronunciation-theory/${VERSION}/`, import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let bad = 0;
for (const loc of LOCALES) {
  // The pair quiz answers with the language's own «you heard {w}»: its first words prove the feedback came.
  const strings = JSON.parse(readFileSync(new URL(`../src/strings/${loc}.json`, import.meta.url), 'utf8'));
  const heard = strings.js.pairFb.split('{w}')[0].trim();
  for (const [w, scheme] of [[1100, 'light'], [390, 'dark']]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 }, colorScheme: scheme });
    const tag = `${loc} ${w}`;
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
    page.on('requestfailed', (r) => errors.push(`${tag}: failed ${r.url()}`));
    page.on('request', (r) => { if (!r.url().startsWith('file://') && !r.url().startsWith('data:')) errors.push(`${tag}: outside request ${r.url()}`); });
    const PAGE = `file://${DIR}${loc}.html?theme=${scheme}`;
    await page.goto(PAGE);
    const head = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        lang: document.documentElement.lang,
        theme: document.documentElement.dataset.theme ?? document.documentElement.className,
        onest: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Onest' && f.status === 'loaded').length,
      };
    });
    if (head.lang !== loc || !head.onest) { bad++; console.log('head', tag, JSON.stringify(head)); }
    const tabs = await page.$$eval('.tabs a', (as) => as.map((a) => a.getAttribute('href').slice(1)));
    for (const t of tabs) {
      if (ONLY && !ONLY.includes(t)) continue;
      await page.goto(`${PAGE}#${t}`);
      await page.waitForTimeout(300);
      const r = await page.evaluate((id) => {
        const m = document.getElementById(id);
        const btns = [...m.querySelectorAll('button[data-w], button[data-a], button[data-f]')];
        return {
          visible: !m.hidden,
          buttons: btns.length,
          disabled: btns.filter((b) => b.disabled).map((b) => b.textContent.trim()),
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          quizzes: [...m.querySelectorAll('.quiz[data-pairs]')].map((q) => ({ id: q.id, hidden: q.hidden })),
        };
      }, t);
      // Play every sound button once, briefly: a missing file shows up as a failed request.
      const handles = await page.$$(`#${t} button[data-w]:not([disabled]), #${t} button[data-a]`);
      let played = 0;
      for (const h of handles) {
        if (!(await h.isVisible())) continue;
        await h.click();
        await page.waitForTimeout(60);
        played++;
      }
      for (const q of r.quizzes) {
        if (q.hidden) { bad++; console.log('quiz hidden', tag, t, q.id); continue; }
        await page.click(`#${q.id} .pq-play`);
        await page.click(`#${q.id} .pq-choices button >> nth=0`);
        const fb = await page.textContent(`#${q.id} .pq-fb`);
        if (!fb.includes(heard)) { bad++; console.log('quiz feedback missing', tag, t, q.id, JSON.stringify(fb)); }
      }
      if (t === 'konsonanter') {
        for (const k of ['kj', 'sj', 'ng', 'rs', 'h']) {
          await page.click(`.ck[data-k="${k}"]`);
          const name = await page.textContent('#cpanel h3');
          const arrows = await page.$$eval('#cmap path[marker-end="url(#ah-cerr)"]', (p) => p.length);
          if (w === 1100) console.log('  map', loc, k, name, 'arrows', arrows);
        }
        await page.click('.ck[data-k="kj"]');
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${loc}-${t}-${w}.png`, fullPage: true });
      if (r.disabled.length || r.overflow || !r.visible) bad++;
      console.log(tag, t, JSON.stringify({ ...r, quizzes: r.quizzes.length, played }));
    }
    await page.close();
  }
}
await browser.close();
console.log('version', VERSION, 'errors', errors.length ? errors : 'none');
process.exit(bad || errors.length ? 1 : 0);
