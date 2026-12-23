'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import type { Container } from '@/features/content/types';

import { useLessonExercises, useSetTextLink } from '../api/use-exercise-links';
import type { LevelExercise } from '../lib/level-grammar-rules';
import { MaterialExercisesCard } from './material-exercises-card';

/** The exercises written to one lesson — a reading, a recording or a video. */
export function TextExercisesCard({
  lessonId,
  lessonTitle,
  container,
  levelExercises = [],
  courseExercises = [],
  unsaved,
}: {
  lessonId: string;
  lessonTitle: string;
  container: Container;
  levelExercises?: LevelExercise[];
  courseExercises?: LevelExercise[];
  unsaved?: boolean;
}) {
  const t = useTranslations('Authoring.materialExercises');
  const linked = useLessonExercises(lessonId);
  const setLink = useSetTextLink();
  const write = (exerciseId: string, isLinked: boolean) =>
    setLink.mutate(
      { lessonId, exerciseId, linked: isLinked },
      { onError: () => toast.error(t('saveFailed')) },
    );

  return (
    <MaterialExercisesCard
      home={{ kind: 'text', id: lessonId, title: lessonTitle }}
      container={container}
      linked={linked.data ?? []}
      levelExercises={levelExercises}
      courseExercises={courseExercises}
      loadFailed={linked.isError}
      unsaved={unsaved}
      onLink={(exerciseId) => write(exerciseId, true)}
      onUnlink={(exerciseId) => write(exerciseId, false)}
    />
  );
}
