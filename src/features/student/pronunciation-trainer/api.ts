import { uploadRecording, type AssetResponse } from '@/features/media';
import type { Capture } from '@/features/student/exercises/recorder';
import { answerOf, type SentenceAnswer } from '@/features/student/prosody';

import type { TimedSound } from './waves';

/*
 * The pronunciation trainer of a reading (platform plan 95, step 4; web phase 3, step 12).
 *
 * exercise-engine `GET /exercises/:exerciseId/attempts/:attemptId/trainer` — the words to
 * practise (weak first, function words left out: Q1, Q2) — and
 * `GET …/trainer/words/:word/reference?itemId=` — the word alone by Azure Finn, made once for
 * everyone (Q4–Q7): a signed link to a WAV with silence trimmed, its length, waveform and sounds
 * on its own time axis, or `none` with why. A try is the existing `sentence-checks` with the
 * word as the sentence. Both through the BFF; the parsers copy field by field, and an answer
 * they cannot read in full is no answer.
 */

export interface TrainerWord {
  /** The prompt (passage) the word is in. */
  itemId: string;
  /** Lower case, as the review names it. */
  word: string;
  /** The last machine review of this exercise found it unclear or remarked its sound. */
  weak: boolean;
}

export interface TrainerWords {
  language: string;
  words: TrainerWord[];
}

export type TrainerReference =
  | {
      status: 'ok';
      word: string;
      clipUrl: string;
      durationMs: number;
      /** Loudness over the clip, loudest = 1. */
      peaks: number[];
      /** Null when the clip's sounds could not be aligned. */
      sounds: TimedSound[] | null;
      tone: 1 | 2 | null;
    }
  | {
      status: 'none';
      word: string;
      /** `tone_mismatch`, `tone_unsure`, `not_in_lexicon`, `tone_ambiguous`, `not_a_word`, … */
      reason: string;
      tone: 1 | 2 | null;
    };

/** A trainer request the BFF answered with an error; `status` 0 — the network itself. */
export class TrainerRequestError extends Error {
  constructor(readonly status: number) {
    super(`Trainer request failed (${status})`);
    this.name = 'TrainerRequestError';
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const toneOf = (v: unknown): 1 | 2 | null => (v === 1 || v === 2 ? v : null);

export function parseTrainerWords(raw: unknown): TrainerWords | null {
  if (!isRecord(raw) || !isString(raw.language) || !Array.isArray(raw.words)) return null;
  const words: TrainerWord[] = [];
  for (const entry of raw.words) {
    if (!isRecord(entry) || !isString(entry.itemId) || !isString(entry.word) || entry.word === '') {
      continue;
    }
    words.push({ itemId: entry.itemId, word: entry.word, weak: entry.weak === true });
  }
  return { language: raw.language, words };
}

/** The sounds of a clip in order; any one unreadable — no sounds at all, never half of them. */
export function parseTimedSounds(raw: unknown): TimedSound[] | null {
  if (!Array.isArray(raw)) return null;
  const sounds: TimedSound[] = [];
  for (const entry of raw) {
    if (
      !isRecord(entry) ||
      !isString(entry.symbol) ||
      !isNumber(entry.startMs) ||
      !isNumber(entry.durationMs)
    ) {
      return null;
    }
    sounds.push({ symbol: entry.symbol, startMs: entry.startMs, durationMs: entry.durationMs });
  }
  return sounds;
}

export function parseTrainerReference(raw: unknown): TrainerReference | null {
  if (!isRecord(raw) || !isString(raw.word)) return null;
  const tone = toneOf(raw.tone);
  if (raw.status === 'none') {
    return {
      status: 'none',
      word: raw.word,
      reason: isString(raw.reason) ? raw.reason : 'unknown',
      tone,
    };
  }
  if (raw.status !== 'ok' || !isString(raw.clipUrl) || !isNumber(raw.durationMs)) return null;
  if (raw.durationMs <= 0) return null;
  return {
    status: 'ok',
    word: raw.word,
    clipUrl: raw.clipUrl,
    durationMs: raw.durationMs,
    peaks: Array.isArray(raw.peaks) ? raw.peaks.filter(isNumber) : [],
    sounds: parseTimedSounds(raw.sounds),
    tone,
  };
}

const trainerPath = (exerciseId: string, attemptId: string) =>
  `/api/exercises/${exerciseId}/attempts/${attemptId}/trainer`;

async function getJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new TrainerRequestError(0);
  }
  if (!res.ok) throw new TrainerRequestError(res.status);
  return res.json().catch(() => null);
}

export async function fetchTrainerWords(
  exerciseId: string,
  attemptId: string,
): Promise<TrainerWords> {
  const answer = parseTrainerWords(await getJson(trainerPath(exerciseId, attemptId)));
  if (answer === null) throw new TrainerRequestError(502);
  return answer;
}

export async function fetchTrainerReference(
  exerciseId: string,
  attemptId: string,
  itemId: string,
  word: string,
): Promise<TrainerReference> {
  const url =
    `${trainerPath(exerciseId, attemptId)}/words/${encodeURIComponent(word)}/reference` +
    `?itemId=${encodeURIComponent(itemId)}`;
  const answer = parseTrainerReference(await getJson(url));
  if (answer === null) throw new TrainerRequestError(502);
  return answer;
}

/* ── A try ─────────────────────────────────────────────────────────── */

/** media-service makes the speech variant after finalize; the model hears nothing before it. */
const READY_POLL_MS = 700;
const READY_POLLS = 30;
const SETTLED = new Set(['READY', 'FAILED', 'DELETED']);

/** What a try of one word gave: how it was heard, and the server's waveform of it if it came. */
export interface TrySaid {
  /** `line` `closed` — the attempt can no longer be checked (403 / 409): stop offering. */
  answer: SentenceAnswer;
  /** media-service's 100 points over the whole recording, read before the asset is deleted. */
  peaks: number[] | null;
  durationMs: number | null;
}

export interface SayWordInput {
  exerciseId: string;
  attemptId: string;
  itemId: string;
  /** The word as the passage writes it — what the speech model is told to hear. */
  word: string;
  capture: Capture;
  explanationLanguage: string;
}

function extensionOf(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

async function untilProcessed(
  assetId: string,
  wait: (ms: number) => Promise<void>,
): Promise<Pick<TrySaid, 'peaks' | 'durationMs'>> {
  for (let i = 0; i < READY_POLLS; i++) {
    try {
      const res = await fetch(`/api/media/assets/${assetId}`);
      if (!res.ok) break;
      const asset = (await res.json()) as AssetResponse;
      if (asset.status === undefined || SETTLED.has(asset.status)) {
        return { peaks: asset.peaks ?? null, durationMs: asset.durationMs ?? null };
      }
    } catch {
      break;
    }
    await wait(READY_POLL_MS);
  }
  return { peaks: null, durationMs: null };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * One try of a word (Q3 = A: every try is heard): the take goes up as a recording of the
 * attempt, waits for media-service to process it (its waveform, and the speech variant the
 * model hears), is heard through `sentence-checks` with the word as the sentence, and is deleted
 * — a try is not a hand-in, the teacher never hears it. Never rejects.
 */
export async function sayWord(input: SayWordInput, wait = sleep): Promise<TrySaid> {
  const failed: TrySaid = {
    answer: { kind: 'line', line: 'failed' },
    peaks: null,
    durationMs: null,
  };
  let assetId: string;
  try {
    ({ assetId } = await uploadRecording({
      blob: input.capture.blob,
      mimeType: input.capture.mimeType,
      attemptId: input.attemptId,
      filename: `${input.itemId}-word.${extensionOf(input.capture.mimeType)}`,
    }));
  } catch {
    return failed;
  }
  try {
    const wave = await untilProcessed(assetId, wait);
    const res = await fetch(
      `/api/exercises/${input.exerciseId}/attempts/${input.attemptId}/sentence-checks`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          itemId: input.itemId,
          sentence: input.word,
          recordingAssetId: assetId,
          explanationLanguage: input.explanationLanguage,
        }),
      },
    );
    if (res.status === 403 || res.status === 409) {
      return { ...wave, answer: { kind: 'line', line: 'closed' } };
    }
    if (!res.ok) return { ...wave, answer: { kind: 'line', line: 'failed' } };
    return { ...wave, answer: answerOf(await res.json().catch(() => null)) };
  } catch {
    return failed;
  } finally {
    // A failed delete costs storage only.
    void fetch(`/api/media/assets/${assetId}`, { method: 'DELETE' }).catch(() => undefined);
  }
}
