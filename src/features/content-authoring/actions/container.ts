'use server';

import { revalidatePath } from 'next/cache';

import { serverFetch } from '@/lib/api/server-fetcher';
import { AppError } from '@/lib/errors';
import { tryAction } from '@/lib/result';
import type { AccessTier, Container, DifficultyLevel, Visibility } from '@/features/content/types';

import { containerFormSchema, type ContainerFormValues } from '../schemas/container';
import { addItemToDraft, assignItemSection } from '../lib/container-items';

export async function createContainerAction(input: ContainerFormValues) {
  return tryAction(async () => {
    const parsed = containerFormSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError(
        'validation',
        'Invalid input',
        parsed.error.flatten((i) => i.message),
      );
    }

    const data = parsed.data;

    const container = await serverFetch<Container>({
      service: 'content',
      path: '/containers',
      method: 'POST',
      body: {
        title: data.title,
        ...(data.description && { description: data.description }),
        containerType: data.containerType,
        targetLanguage: data.targetLanguage,
        baseLanguage: data.baseLanguage,
        difficultyLevel: data.difficultyLevel,
        visibility: data.visibility,
        accessTier: data.accessTier,
        ...(data.levelSystem && { levelSystem: data.levelSystem }),
      },
    });

    revalidatePath('/school/content');
    return container;
  });
}

/**
 * Creates a module (a `Container(containerType=module)`) and attaches it to
 * the course's draft version as a `container`-type item, optionally assigned
 * to a level (a section on the course container). Used by the curriculum
 * tree's "Add module" affordance.
 */
export async function createModuleAction(
  courseContainerId: string,
  title: string,
  targetLanguage: string,
  difficultyLevel: DifficultyLevel,
  visibility: Visibility,
  accessTier: AccessTier,
  levelSectionId?: string | null,
  ownerSchoolId?: string | null,
) {
  return tryAction(async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new AppError('validation', 'Invalid input', { title: ['Required'] });
    }

    // The server cannot know the parent yet (the module is created before it is put in the
    // course), so the module takes the course's explanation language from here.
    const course = await serverFetch<Container>({
      service: 'content',
      path: `/containers/${courseContainerId}`,
      method: 'GET',
    });

    const module_ = await serverFetch<Container>({
      service: 'content',
      path: '/containers',
      method: 'POST',
      body: {
        title: trimmed,
        containerType: 'module',
        targetLanguage,
        ...(course.baseLanguage && { baseLanguage: course.baseLanguage }),
        difficultyLevel,
        visibility,
        accessTier,
        // A module inherits its course's school; without it `school_private`
        // is rejected (content-service `getValidVisibilities`).
        ...(ownerSchoolId && { ownerSchoolId }),
      },
    });

    const item = await addItemToDraft(courseContainerId, 'container', module_.id);
    if (levelSectionId) {
      await assignItemSection(courseContainerId, item.id, levelSectionId);
    }

    revalidatePath(`/school/content/${courseContainerId}`);
    return { moduleContainerId: module_.id, itemId: item.id };
  });
}

/** Renames a container (e.g. a module) without touching its other fields — used by the curriculum-tree Inspector. */
export async function renameContainerAction(id: string, title: string) {
  return tryAction(async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new AppError('validation', 'Invalid input', { title: ['Required'] });
    }

    await serverFetch({
      service: 'content',
      path: `/containers/${id}`,
      method: 'PATCH',
      body: { title: trimmed },
    });

    revalidatePath(`/school/content/${id}`);
  });
}

/**
 * Replaces a module's learning goals with `goals`, in that order. The list is
 * sent whole — content-service has no per-goal rows — and an empty one clears it.
 */
export async function setContainerLearningGoalsAction(id: string, goals: string[]) {
  return tryAction(async () => {
    await serverFetch({
      service: 'content',
      path: `/containers/${id}`,
      method: 'PATCH',
      body: { learningGoals: goals },
    });

    revalidatePath(`/school/content/${id}`);
  });
}

/**
 * Sets the English subtitle the curriculum tree reports as `titleEn` — a
 * container *localization* row (`languageCode: 'en'`,
 * `get-curriculum-tree.handler.ts`), not a field on the container itself.
 *
 * Which request to send depends on whether that row already exists, and the
 * tree already answers that: `titleEn === null` means there is none. Clearing
 * the field deletes the row rather than storing an empty title — a blank
 * localization would still be a localization, and would keep claiming the
 * module has an English name.
 */
export async function setContainerTitleEnAction(id: string, titleEn: string, hasExisting: boolean) {
  return tryAction(async () => {
    const trimmed = titleEn.trim();

    if (!trimmed) {
      if (hasExisting) {
        await serverFetch({
          service: 'content',
          path: `/containers/${id}/localizations/en`,
          method: 'DELETE',
        });
      }
    } else if (hasExisting) {
      await serverFetch({
        service: 'content',
        path: `/containers/${id}/localizations/en`,
        method: 'PATCH',
        body: { title: trimmed },
      });
    } else {
      await serverFetch({
        service: 'content',
        path: `/containers/${id}/localizations`,
        method: 'POST',
        body: { languageCode: 'en', title: trimmed },
      });
    }

    revalidatePath(`/school/content/${id}`);
  });
}

export async function updateContainerAction(id: string, input: ContainerFormValues) {
  return tryAction(async () => {
    const parsed = containerFormSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError(
        'validation',
        'Invalid input',
        parsed.error.flatten((i) => i.message),
      );
    }

    const data = parsed.data;
    // containerType cannot be changed after creation — not sent on update.
    const body: Record<string, unknown> = {
      title: data.title,
      description: data.description ?? null,
      difficultyLevel: data.difficultyLevel,
      visibility: data.visibility,
      accessTier: data.accessTier,
      // Only a course's default changes; the server leaves the exercises already written alone.
      ...(data.containerType === 'course' && { baseLanguage: data.baseLanguage }),
      // Course-only; harmless no-op on other container types.
      ...(data.gatingMode && { gatingMode: data.gatingMode }),
    };

    await serverFetch({
      service: 'content',
      path: `/containers/${id}`,
      method: 'PATCH',
      body,
    });

    revalidatePath('/school/content');
    revalidatePath(`/school/content/${id}`);
  });
}

/**
 * The author's say on whether the course is still looked after (plan 90, phase 5, Q5).
 * `unmaintained` keeps it in the catalogue with a badge; `obsolete` takes it out and closes
 * it to new learners; `maintained` undoes either.
 */
export async function setContainerMaintenanceAction(
  id: string,
  status: 'maintained' | 'unmaintained' | 'obsolete',
) {
  return tryAction(async () => {
    await serverFetch({
      service: 'content',
      path: `/containers/${id}/maintenance`,
      method: 'PUT',
      body: { status },
    });

    revalidatePath(`/school/content/${id}`);
  });
}
