'use client';

import { useEffect, useState } from 'react';

const NONE: ReadonlyMap<string, string> = new Map();

/**
 * Task key → its name in the learner's language, asked only when there is a mark to name
 * (`language` null otherwise). A failed read leaves the names empty; the marks still show.
 */
export function useSpeechTaskNames(
  language: string | null,
  locale: string,
): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(NONE);

  useEffect(() => {
    if (language === null) return;
    let alive = true;
    fetch(`/api/speech-tasks?language=${encodeURIComponent(language)}&locale=${locale}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { tasks?: { key: string; title: string }[] };
        if (alive) setNames(new Map((data.tasks ?? []).map((task) => [task.key, task.title])));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [language, locale]);

  return names;
}
