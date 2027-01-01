// Shoots the product screens of the public site (platform plan 108, session D2) into
// public/marketing/shots/<locale>/<id>-<light|dark>.webp.
//
// Preconditions: the dev stand is up, `npm run dev` answers, and the demo data exists
// (ssz-platform/infrastructure/scripts/plan-108-demo-data.mts). Only made-up people are shown.
// What a model would answer comes from `product-screen-mocks.mjs`: no paid call is made.
//
// Usage: node scripts/shoot-product-screens.mjs [shotId …]      (no id = every screen)
// Env: BASE (web), GATEWAY (API), DEV_PASSWORD.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

import {
  PRECHECK_DRAFT,
  READING_TITLE,
  mockPrecheck,
  mockReadingReview,
  mockReviewDraft,
  mockSoundSession,
  synthesize,
} from './product-screen-mocks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE ?? 'http://localhost:3000';
const GATEWAY = process.env.GATEWAY ?? 'http://localhost';
const PASSWORD = process.env.DEV_PASSWORD ?? '!Password1234';

const LOCALES = ['en', 'nb'];
const THEMES = ['light', 'dark'];
// 1280×800 at 1.125 gives the 1440×900 file of SHOT_SIZE.desktop, and keeps the text readable
// once the site shows it at half that width.
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.125 };
// 390×844 at 2 gives SHOT_SIZE.phone: the web app on a phone, not the native one.
const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};

// The learner's screens show the platform's own course; its seeded ids are the same everywhere.
const COURSE = 'd1c3f92e-b22d-5fbc-82ce-89ac1f8ffac0'; // norsk-pa-jobb-it
const UNIT_1A = '6a517514-a3c1-5c8e-b223-078c54497a17';
const TEXT_1A = '3c1d82f5-0f79-5772-bcb9-c6f34862869f';
const PROFILE_ESSAY = '6db2a0d6-c275-50d9-b8fc-70b966a7dc91';
const CARD_WORD = 'hjemmekontor';
const GRAMMAR_ESSAY = 'aaa088c5-d535-5838-b05b-c10f9f1e0970';

// --- Demo data ---------------------------------------------------------------------------------

async function api(url, token, body) {
  const res = await fetch(`${GATEWAY}/api/v1/${url}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} → ${res.status} ${await res.text()}`);
  return res.json();
}

const rows = (res) => (Array.isArray(res) ? res : (res.items ?? res.data ?? []));
const found = (value, what) => {
  if (!value) throw new Error(`no ${what} — run plan-108-demo-data.mts first`);
  return value;
};

const email = (who) => `demo-${who}@example.test`;
const token = async (who) =>
  (await api('auth/login', null, { email: email(who), password: PASSWORD, clientType: 'web' }))
    .accessToken;

async function demoIds() {
  const owner = await token('owner');
  const school = found(rows(await api('schools', owner))[0], 'demo school');
  const schoolId = school.id ?? school.schoolId;
  const group = found(
    rows(await api(`schools/${schoolId}/groups`, owner)).find((g) => g.name === 'B1 Kveld'),
    'group «B1 Kveld»',
  );

  const tutor = await token('tutor');
  const workspace = await api('tutoring/workspace', tutor);
  const soloId = workspace.schoolId ?? workspace.id;
  const unit = found(
    rows(await api(`containers?ownerSchoolId=${soloId}&limit=50`, tutor)).find(
      (c) => c.title === 'Småprat på jobben',
    ),
    'tutor unit',
  );
  const exercise = found(
    rows(
      await api(`containers/${unit.id}/versions/${unit.currentPublishedVersionId}/items`, tutor),
    )[0],
    'tutor exercise',
  );

  // The essay left in the teacher's queue.
  const queued = await token('student-5');
  const attempt = found(
    rows(await api(`exercises/${PROFILE_ESSAY}/attempts`, queued)).find(
      (a) => a.status === 'ROUTED_FOR_REVIEW',
    ),
    'essay in the review queue',
  );

  const learner = await token('learner');
  const instructions = {};
  for (const locale of LOCALES) {
    instructions[locale] = await api(`sound-atoms/nb:kj?locale=${locale}`, learner);
  }

  return {
    schoolId,
    groupId: group.id,
    soloId,
    unitId: unit.id,
    exerciseId: exercise.itemId,
    submissionId: attempt.id ?? attempt.attemptId,
    instructions,
  };
}

// --- The screens -------------------------------------------------------------------------------

const messages = (locale, namespace) =>
  JSON.parse(readFileSync(path.join(ROOT, 'messages', locale, `${namespace}.json`), 'utf8'));

/** Puts the block that holds `text` just under the top of the scrolling area. */
async function scrollToBlock(page, text) {
  await page
    .getByText(text, { exact: true })
    .first()
    .evaluate((el) => {
      const block = el.closest('[data-slot="card"], section') ?? el.parentElement.parentElement;
      block.style.scrollMarginTop = '16px';
      block.scrollIntoView({ block: 'start' });
    });
}

let voices;
/** The word as the model says it and as the learner did, made once a run. */
const kj = async () =>
  (voices ??= { model: await synthesize('kjøpe', 1.3), take: await synthesize('kjøpe', 1.6) });

async function openSession(page, locale) {
  await page.getByRole('button', { name: messages(locale, 'Pronunciation').start.begin }).click();
  await page
    .getByRole('button', { name: messages(locale, 'Pronunciation').record.record })
    .waitFor();
}

const soundScreen = {
  who: 'learner',
  path: () => '/student/pronunciation',
  frame: PHONE,
  microphone: true,
  mock: async (page, locale, ids) => {
    const card = ids.instructions[locale];
    await mockSoundSession(page, { locale, instruction: card, ...(await kj()) });
  },
};

// The teacher's decision panel holds the bottom half of the window: the draft needs the height.
const TALL = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const SHOTS = {
  // 1 — what went wrong with a sound, the model beside the learner's take
  soundFeedbackCard: {
    ...soundScreen,
    prepare: async (page, locale, ids) => {
      await openSession(page, locale, ids);
      const t = messages(locale, 'Pronunciation');
      await page.getByRole('button', { name: t.record.record }).click();
      await page.waitForTimeout(1500);
      // The take may already have stopped itself.
      const stop = page.getByRole('button', { name: t.record.stop });
      if (await stop.isVisible()) await stop.click();
      await page.getByTestId('take-comparison').waitFor({ timeout: 60_000 });
      await page.waitForTimeout(1000);
      await scrollToBlock(page, t.verdict.missed);
    },
  },
  // 2 — a step of a session: the word, its model and the record button
  soundSessionStep: { ...soundScreen, prepare: openSession },
  // 3 — a text read aloud, the words that did not work marked in it
  readAloudMarked: {
    who: 'learner',
    path: () => '/student/submissions',
    mock: (page, locale) => mockReadingReview(page, { locale }),
    prepare: async (page, locale) => {
      await page.getByText(READING_TITLE[locale]).click();
      const label = messages(locale, 'Review').aiReview.label;
      await page.getByRole('region', { name: label }).evaluate((el) => {
        el.style.scrollMarginTop = '16px';
        el.scrollIntoView({ block: 'start' });
      });
    },
  },
  // 5 — a draft checked before it is handed in
  precheckAnswer: {
    who: 'learner',
    path: () => `/student/exercises/${GRAMMAR_ESSAY}`,
    mock: (page, locale) => mockPrecheck(page, { locale }),
    prepare: async (page, locale) => {
      await page.locator('textarea').first().fill(PRECHECK_DRAFT);
      const { precheck } = messages(locale, 'ExerciseRunner');
      await page.getByRole('button', { name: precheck.button, exact: true }).click();
      await page.getByText('får folk ofte jobb').first().scrollIntoViewIfNeeded();
    },
  },
  // 11 — a model's draft beside the work, for the teacher to take or drop
  reviewQueueAiDraft: {
    who: 'teacher-1',
    path: (ids) => `/w/${ids.schoolId}/review/${ids.submissionId}`,
    mock: (page, locale) => mockReviewDraft(page, { locale }),
    frame: TALL,
    prepare: (page, locale) =>
      page
        .getByRole('region', { name: messages(locale, 'Review').submission.ai.title })
        .evaluate((el) => {
          // The work stays above the draft, so the remark can be read against it.
          const work = el.previousElementSibling ?? el;
          work.style.scrollMarginTop = '8px';
          work.scrollIntoView({ block: 'start' });
        }),
  },
  // 4 — a text with one paragraph translated and one word's card open
  lessonText: {
    who: 'learner',
    path: () => `/student/courses/${COURSE}/${UNIT_1A}/${TEXT_1A}`,
    prepare: async (page, locale) => {
      const { showTranslation } = messages(locale, 'Learning').reader.text.page;
      const toggle = page.getByRole('button', { name: showTranslation }).first();
      await toggle.click();
      await page.getByText(CARD_WORD, { exact: true }).first().click();
      // The paragraph and its translation together, under the reader's own header.
      await page
        .getByText(CARD_WORD, { exact: true })
        .first()
        .evaluate((el) => {
          const paragraph = el.closest('p') ?? el.parentElement;
          paragraph.style.scrollMarginTop = '16px';
          paragraph.scrollIntoView({ block: 'start' });
        });
    },
  },
  // 7 — a handed-in text beside the author's answer, waiting for the learner's own rating
  selfCheckModel: {
    who: 'learner',
    path: () => `/student/exercises/${PROFILE_ESSAY}`,
    prepare: (page, locale) =>
      page
        .getByText(messages(locale, 'ExerciseRunner').writingTask.rewriteUnread, { exact: true })
        .evaluate((el) => {
          el.style.scrollMarginBottom = '24px';
          el.scrollIntoView({ block: 'end' });
        }),
  },
  // 8 — what is due for review, each exercise with its date
  reviewQueueCard: { who: 'learner', path: () => '/student/srs' },
  // 9 — the learner's own words
  myWords: { who: 'learner', path: () => '/student/my-words' },
  // 10 — the review queue on a phone
  phoneLessonReview: { who: 'learner', path: () => '/student/srs', frame: PHONE },
  // 12 — a group's timetable and lesson journal
  groupSchedule: {
    who: 'owner',
    path: (ids) => `/w/${ids.schoolId}/groups/${ids.groupId}?tab=schedule`,
    prepare: (page, locale) =>
      scrollToBlock(page, messages(locale, 'Groups').schedule.timelineHeading),
  },
  // 13 — the exercise builder beside the learner's view of it
  exerciseBuilder: {
    who: 'tutor',
    path: (ids) => `/w/${ids.soloId}/content/${ids.unitId}/lessons/${ids.exerciseId}`,
  },
  // 14 — a group's progress: learners by unit, and the weak rules
  groupProgress: {
    who: 'owner',
    path: (ids) => `/w/${ids.schoolId}/groups/${ids.groupId}?tab=progress`,
    prepare: (page, locale) => scrollToBlock(page, messages(locale, 'Analytics').heatmap.title),
  },
  // 15 — the school's AI settings
  schoolAiSettings: {
    who: 'owner',
    path: (ids) => `/w/${ids.schoolId}/settings/precheck`,
  },
};

// --- The camera --------------------------------------------------------------------------------

async function signIn(browser, who) {
  const context = await browser.newContext(DESKTOP);
  const page = await context.newPage();
  await page.goto(`${BASE}/en/login`, { waitUntil: 'networkidle', timeout: 180_000 });
  await page.locator('input[type=email]').fill(email(who));
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.locator('button[type=submit]').click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 120_000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}

async function shoot(browser, id, screen, ids, sessions) {
  const { who, path: screenPath, prepare, frame, mock, microphone } = screen;
  sessions[who] ??= await signIn(browser, who);
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      const context = await browser.newContext({
        ...(frame ?? DESKTOP),
        colorScheme: theme,
        storageState: sessions[who],
        ...(microphone && { permissions: ['microphone'] }),
      });
      await context.addInitScript((value) => localStorage.setItem('theme', value), theme);
      const page = await context.newPage();
      await mock?.(page, locale, ids);
      await page.goto(`${BASE}/${locale}${screenPath(ids)}`, {
        waitUntil: 'networkidle',
        timeout: 180_000,
      });
      // The dev server's badge and the query inspector's button are not part of the product.
      await page.addStyleTag({
        content: 'nextjs-portal, .tsqd-open-btn-container { display: none !important; }',
      });
      await page.waitForTimeout(3000);
      if (prepare) await prepare(page, locale, ids);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(500);

      const dir = path.join(ROOT, 'public', 'marketing', 'shots', locale);
      mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${id}-${theme}.webp`);
      const png = await page.screenshot({ animations: 'disabled' });
      await sharp(png).webp({ quality: 82 }).toFile(file);
      console.log(path.relative(ROOT, file));
      // The refresh token is rotated: the next context starts from the cookies as they are now.
      sessions[who] = await context.storageState();
      await context.close();
    }
  }
}

const asked = process.argv.slice(2);
const unknown = asked.filter((id) => !SHOTS[id]);
if (unknown.length) throw new Error(`unknown screen: ${unknown.join(', ')}`);

const ids = await demoIds();
// The microphone is a synthesized voice: no person is recorded.
const micFile = path.join(tmpdir(), 'plan-108-take.wav');
writeFileSync(micFile, (await kj()).take.wav);
const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${micFile}`,
  ],
});
const sessions = {};
try {
  for (const id of asked.length ? asked : Object.keys(SHOTS)) {
    await shoot(browser, id, SHOTS[id], ids, sessions);
  }
} finally {
  await browser.close();
}
