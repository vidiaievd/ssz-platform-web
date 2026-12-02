import { type NextRequest, NextResponse } from 'next/server';

import { serverFetch } from '@/lib/api/server-fetcher';
import { isAppError } from '@/lib/errors';
import { openableDue, splitDue } from '@/features/learning/lib/due-split';
import type { SrsCard, SrsDueExercise, SrsDueResponse, SrsStats } from '@/features/learning/types';

/** Envelope learning-service returns — it has no `dueCount` field. */
interface UpstreamDueCardsEnvelope {
  cards: SrsCard[];
  reviewedToday: number;
  dailyLimit: number;
  streakDays: number;
}

/**
 * Matches the server's `limit` cap, and is the default too (plan 96, П-17): with 20 the 21st
 * card — a word — fell off the session while the counters still promised it (1.8-29).
 */
const MAX_CARDS = 100;

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const limitParam = Number(searchParams.get('limit'));
  const limit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, MAX_CARDS) : MAX_CARDS;
  // Translation preference for the resolved word content; the server falls
  // back to another language and flags it via `back.fallbackUsed`.
  const language = searchParams.get('language') ?? 'en';
  // The review screen lists exercises by name; the home cards only count them.
  const withTitles = searchParams.get('titles') === '1';

  try {
    // `/srs/due` returns a bounded sample, so the true backlog has to come
    // from `/srs/stats/me` — using `cards.length` under-reports it as soon as
    // the user has more due cards than `limit`.
    const [upstream, stats] = await Promise.all([
      serverFetch<UpstreamDueCardsEnvelope>({
        service: 'progress',
        path: '/srs/due',
        query: { limit, language, includeExamples: true },
      }),
      serverFetch<SrsStats>({ service: 'progress', path: '/srs/stats/me' }),
    ]);

    // A word opens in the session only with its text resolved; an exercise opens on its page.
    const split = splitDue(upstream.cards, (card) => !!card.front);
    const titles = withTitles
      ? await exerciseTitles(
          split.exercises.map((e) => e.exerciseId),
          language,
        )
      : new Map<string, string>();
    const exercises: SrsDueExercise[] = split.exercises.map((e) => ({
      exerciseId: e.exerciseId,
      title: titles.get(e.exerciseId) ?? null,
      dueAt: e.dueAt,
    }));

    const data: SrsDueResponse = {
      ...upstream,
      dueCount: openableDue(split, upstream.cards.length, stats.dueNowCount),
      wordsDue: split.words,
      exercises,
    };
    return NextResponse.json(data);
  } catch (e) {
    if (isAppError(e)) {
      if (e.code === 'unauthenticated')
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      if (e.code === 'rate_limited')
        return NextResponse.json({ error: 'Daily limit reached' }, { status: 429 });
    }
    return NextResponse.json({ error: 'Failed to fetch SRS queue' }, { status: 502 });
  }
}

/** As long as content-service's own name for an exercise in «My work» (`TITLE_MAX`). */
const TITLE_MAX = 120;

interface DisplayedExercise {
  title?: string | null;
  instructions?: { instructionText?: string | null }[] | null;
}

/**
 * The name a learner knows an exercise by: the author's title, else the first line of the
 * instruction in the learner's language — seeded exercises have no title at all, and «My work»
 * names them the same way (content-service, exercise placement).
 */
function exerciseName(exercise: DisplayedExercise): string {
  const title = exercise.title?.trim();
  if (title) return title;
  const text = exercise.instructions?.[0]?.instructionText?.trim() ?? '';
  const line = (text.split('\n')[0] ?? '').replace(/\s+/g, ' ').trim();
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…` : line;
}

/**
 * The exercises' names, read with the learner's session — the same `view` check the exercise
 * page itself passes. The display read carries the instruction and leaves the answers out. A
 * name that cannot be read costs the name, never the row.
 */
async function exerciseTitles(ids: string[], language: string): Promise<Map<string, string>> {
  const read = await Promise.all(
    ids.map(async (id) => {
      try {
        const exercise = await serverFetch<DisplayedExercise>({
          service: 'content',
          path: `/exercises/${id}/display`,
          query: { lang: language },
        });
        return [id, exerciseName(exercise)] as const;
      } catch {
        return [id, ''] as const;
      }
    }),
  );
  return new Map(read.filter(([, title]) => title !== ''));
}
