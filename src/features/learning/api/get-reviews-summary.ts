import 'server-only';

import { z } from 'zod';

import { getMyCourses } from '@/features/student/api/get-my-courses';
import type { StudentCourse } from '@/features/student/types';
import { serverFetch } from '@/lib/api/server-fetcher';
import { env } from '@/lib/env';

import { exerciseIdOf, openableDue, splitDue } from '../lib/due-split';

import type { ReviewCourseBreakdown, ReviewKind, ReviewsSummary, UpcomingReview } from '../types';

/**
 * Cards pulled from the due queue in one go — learning-service's own ceiling on
 * `limit` (`@Max(100)`); asking for more is a 400, which used to leave both the
 * Reviews and the Training screens empty. The true backlog comes from
 * `/srs/stats/me`; due cards beyond this sample are counted, not attributed.
 */
const DUE_CARD_LIMIT = 100;

const EMPTY: ReviewsSummary = {
  totalDue: 0,
  overdueCount: 0,
  byKind: { exercise: 0, vocabulary_word: 0 },
  breakdown: [],
  upcoming: [],
  unattributedDue: 0,
};

/* ── Upstream shapes ───────────────────────────────────────────────
 * Validated rather than trusted: this feeds both the Reviews screen and the
 * nav badge, and a shape change upstream must degrade to "nothing due"
 * instead of rendering NaN counters.
 */

const RawDueCard = z.object({
  id: z.string(),
  contentType: z.string(),
  contentId: z.string(),
  dueAt: z.string(),
});

const RawDueEnvelope = z.object({
  cards: z.array(RawDueCard).default([]),
});

const RawSrsStats = z.object({ dueNowCount: z.number().int().nonnegative() });

const RawLeafItem = z.object({ type: z.string(), id: z.string() });
const RawLeafItems = z.array(RawLeafItem);

const RawWordLists = z.array(z.object({ itemId: z.string(), listId: z.string() }));

type DueCard = z.infer<typeof RawDueCard>;

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/**
 * `SrsContentType` → the UI's closed `ReviewKind`. Unknown types stay unmapped. A gap card
 * (`EXERCISE_GAP`, a `read_aloud` prompt say) is its exercise's — a line of the course, not
 * something «outside every course» (plan 96, П-17; 1.8-29).
 */
function toKind(contentType: string): ReviewKind | null {
  switch (contentType.toUpperCase()) {
    case 'EXERCISE':
    case 'EXERCISE_GAP':
      return 'exercise';
    case 'VOCABULARY_WORD':
      return 'vocabulary_word';
    default:
      return null;
  }
}

/**
 * content-service's leaf-item walk lives behind `/internal/*` (InternalAuthGuard,
 * deliberately not routed through the public gateway), so it is called directly
 * the same way the authoring pre-flight does.
 */
function leafItems(courseId: string): Promise<unknown> {
  return serverFetch({
    service: 'content',
    path: `/internal/containers/${courseId}/leaf-items`,
    directBaseUrl: env.CONTENT_SERVICE_INTERNAL_URL,
    headers: { 'x-internal-token': env.INTERNAL_SERVICE_TOKEN ?? '' },
    anonymous: true,
  });
}

/**
 * Which vocabulary list each due word sits in — one call for the whole queue (1.8-201:
 * expanding every list of every course instead ran into the gateway's rate limit).
 * The route also renders translations; only the ids are read here.
 */
function wordLists(itemIds: string[]): Promise<unknown> {
  return serverFetch({
    service: 'content',
    path: '/internal/vocabulary-items/batch-display',
    method: 'POST',
    body: { vocabularyItemIds: itemIds, translationLanguage: 'en' },
    directBaseUrl: env.CONTENT_SERVICE_INTERNAL_URL,
    headers: { 'x-internal-token': env.INTERNAL_SERVICE_TOKEN ?? '' },
    anonymous: true,
  });
}

/** The id the content index knows a card by: its exercise for exercise and gap cards. */
function indexKey(card: DueCard): string {
  return exerciseIdOf(card) ?? card.contentId;
}

/**
 * The cards as the learner opens them: one per word, one per exercise (its gaps folded in,
 * earliest due date kept). Every count on the Reviews and Training screens is over these.
 */
function openableCards(cards: DueCard[]): DueCard[] {
  const seen = new Map<string, DueCard>();
  const out: DueCard[] = [];
  for (const card of cards) {
    const exerciseId = exerciseIdOf(card);
    if (exerciseId === null) {
      out.push(card);
      continue;
    }
    const known = seen.get(exerciseId);
    if (known === undefined) {
      const folded = { ...card, contentType: 'EXERCISE', contentId: exerciseId };
      seen.set(exerciseId, folded);
      out.push(folded);
    } else if (card.dueAt < known.dueAt) {
      known.dueAt = card.dueAt;
    }
  }
  return out;
}

/**
 * `contentId → courseId` for the due cards that sit in one of the student's courses.
 *
 * An SRS card carries no course reference, so each course is walked once for its
 * exercises and vocabulary lists. A word card points at a vocabulary *item*, which
 * the course does not list, so the queue's words are asked for their lists in one
 * call. The number of calls does not grow with the number of lists or cards.
 */
async function buildContentIndex(
  courses: StudentCourse[],
  cards: DueCard[],
): Promise<Map<string, string>> {
  const index = new Map<string, string>();
  if (!cards.length || !env.CONTENT_SERVICE_INTERNAL_URL) return index;

  const wordIds = cards.filter((c) => toKind(c.contentType) === 'vocabulary_word').map(indexKey);

  const [perCourse, rawWords] = await Promise.all([
    Promise.all(
      courses.map(async (course) => {
        const raw = await safe(() => leafItems(course.containerId), null);
        return { courseId: course.containerId, items: RawLeafItems.safeParse(raw).data ?? [] };
      }),
    ),
    wordIds.length ? safe(() => wordLists(wordIds), null) : null,
  ]);

  // First course wins: content shared between two courses still needs one home, and
  // attributing it twice would double-count the backlog.
  const listCourse = new Map<string, string>();
  for (const { courseId, items } of perCourse) {
    for (const item of items) {
      const target =
        item.type === 'EXERCISE' ? index : item.type === 'VOCABULARY_LIST' ? listCourse : null;
      if (target && !target.has(item.id)) target.set(item.id, courseId);
    }
  }

  for (const { itemId, listId } of RawWordLists.safeParse(rawWords).data ?? []) {
    const courseId = listCourse.get(listId);
    if (courseId) index.set(itemId, courseId);
  }

  return index;
}

/** Start of the current UTC day — the boundary between "overdue" and "due today". */
function startOfDay(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

function courseMeta(course: StudentCourse) {
  return {
    courseId: course.containerId,
    courseTitle: course.title,
    language: course.targetLanguage,
    level: course.level,
  };
}

function buildBreakdown(
  cards: DueCard[],
  index: Map<string, string>,
  courses: Map<string, StudentCourse>,
): { breakdown: ReviewCourseBreakdown[]; unattributedDue: number } {
  const byRow = new Map<string, ReviewCourseBreakdown>();
  let unattributedDue = 0;

  for (const card of cards) {
    const kind = toKind(card.contentType);
    const course = courses.get(index.get(indexKey(card)) ?? '');
    if (!kind || !course) {
      unattributedDue += 1;
      continue;
    }

    const key = `${course.containerId}:${kind}`;
    const row = byRow.get(key);
    if (row) {
      row.dueCount += 1;
    } else {
      byRow.set(key, { ...courseMeta(course), kind, dueCount: 1 });
    }
  }

  const breakdown = [...byRow.values()].sort(
    (a, b) => b.dueCount - a.dueCount || a.courseTitle.localeCompare(b.courseTitle),
  );

  return { breakdown, unattributedDue };
}

function buildUpcoming(
  cards: DueCard[],
  index: Map<string, string>,
  courses: Map<string, StudentCourse>,
  now: Date,
): UpcomingReview[] {
  const byDay = new Map<string, UpcomingReview>();

  for (const card of cards) {
    const dueAt = Date.parse(card.dueAt);
    if (!Number.isFinite(dueAt) || dueAt <= now.getTime()) continue;

    const course = courses.get(index.get(indexKey(card)) ?? '');
    if (!course) continue;

    const day = new Date(dueAt).toISOString().slice(0, 10);
    const key = `${course.containerId}:${day}`;
    const row = byDay.get(key);
    if (row) {
      row.count += 1;
    } else {
      const { courseId, courseTitle, language } = courseMeta(course);
      byDay.set(key, { courseId, courseTitle, language, dueAt: day, count: 1 });
    }
  }

  return [...byDay.values()].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/**
 * Everything the Reviews screen needs, aggregated in the BFF: how much is due,
 * how much of it is overdue, and which course and kind each item belongs to.
 *
 * Purely a composition of existing endpoints — learning-service owns the
 * schedule, content-service owns the structure, and neither knows about the
 * other. Every upstream call degrades individually: a missing course index
 * moves items into `unattributedDue` rather than losing them.
 */
export async function getReviewsSummary(myUserId: string): Promise<ReviewsSummary> {
  const now = new Date();

  const [rawDue, rawStats, courseList] = await Promise.all([
    safe(
      () =>
        serverFetch({
          service: 'progress',
          path: '/srs/due',
          query: { limit: String(DUE_CARD_LIMIT) },
        }),
      null,
    ),
    safe(() => serverFetch({ service: 'progress', path: '/srs/stats/me' }), null),
    safe(() => getMyCourses(myUserId), [] as StudentCourse[]),
  ]);

  const sample = RawDueEnvelope.safeParse(rawDue).data?.cards ?? [];
  if (!sample.length) return EMPTY;
  // The sample is at most DUE_CARD_LIMIT cards; the rest of the backlog is known by count only.
  const totalCards = Math.max(
    sample.length,
    RawSrsStats.safeParse(rawStats).data?.dueNowCount ?? 0,
  );
  // Counted as they open (plan 96, П-17): an exercise and its gaps once, kinds the web cannot
  // open (none today — the queue serves no shadow cards) not at all.
  const cards = openableCards(sample).filter((card) => toKind(card.contentType) !== null);
  const totalDue = openableDue(splitDue(sample), sample.length, totalCards);

  const byKind: Record<ReviewKind, number> = { exercise: 0, vocabulary_word: 0 };
  for (const card of cards) {
    const kind = toKind(card.contentType);
    if (kind) byKind[kind] += 1;
  }

  const courses = new Map(courseList.map((c) => [c.containerId, c]));
  const index = await buildContentIndex(courseList, cards);
  const { breakdown, unattributedDue } = buildBreakdown(cards, index, courses);

  const dayStart = startOfDay(now);
  const overdueCount = cards.filter((c) => {
    const dueAt = Date.parse(c.dueAt);
    return Number.isFinite(dueAt) && dueAt < dayStart;
  }).length;

  return {
    totalDue,
    overdueCount,
    byKind,
    breakdown,
    upcoming: buildUpcoming(cards, index, courses, now),
    // Rows still add up to `totalDue`: what lies beyond the sample has no course to show.
    unattributedDue: unattributedDue + (totalDue - cards.length),
  };
}
