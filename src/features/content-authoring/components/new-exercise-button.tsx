'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { Container } from '@/features/content/types';
import { wsHref } from '@/features/workspaces/lib/href';
import { useRouter } from '@/lib/i18n/navigation';

import type { ExerciseHome } from '../lib/exercise-home';
import { AddLessonPicker } from './add-lesson-picker';

/**
 * Creates an exercise from the text or rule it is for (plan 101, step 39) and opens its
 * constructor. `unsaved` holds the button back: leaving the editor would drop the edits.
 */
export function NewExerciseButton({
  home,
  container,
  label,
  unsaved = false,
  variant = 'outline',
}: {
  home: ExerciseHome;
  /** The module the material lives in — the exercise is created there. */
  container: Container;
  label: string;
  unsaved?: boolean;
  variant?: 'outline' | 'ghost';
}) {
  const t = useTranslations('Authoring.materialExercises');
  const params = useParams<{ workspaceId: string; id: string }>();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={variant}
        disabled={unsaved}
        title={unsaved ? t('saveFirst') : undefined}
        onClick={() => setOpen(true)}
      >
        <Plus className="mr-1.5 size-3.5" aria-hidden />
        {label}
      </Button>
      {open ? (
        <AddLessonPicker
          open
          onOpenChange={setOpen}
          moduleContainerId={container.id}
          home={home}
          targetLanguage={container.targetLanguage}
          difficultyLevel={container.difficultyLevel}
          visibility={container.visibility}
          ownerSchoolId={container.ownerSchoolId}
          onCreated={(itemId) =>
            router.push(wsHref(params.workspaceId, `content/${params.id}/lessons/${itemId}`))
          }
        />
      ) : null}
    </>
  );
}
