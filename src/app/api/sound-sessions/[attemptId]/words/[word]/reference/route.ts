import { type NextRequest } from 'next/server';

import { soundSessionCall } from '@/lib/api/sound-session-proxy';

/**
 * A word of the session alone (platform plan 91, П-23): the reading trainer's reference — the
 * language's voice, toneme checked, made once for everyone. `none` — no clip, no «Слово» button.
 * Only a word the session says (422 `WORD_NOT_IN_SESSION` otherwise): the platform pays.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ attemptId: string; word: string }> },
) {
  const { attemptId, word } = await params;
  return soundSessionCall({
    service: 'exercises',
    // `word` arrives decoded; it goes up encoded again — «blå» is a word too.
    path: `/sound-sessions/${encodeURIComponent(attemptId)}/words/${encodeURIComponent(word)}/reference`,
  });
}
